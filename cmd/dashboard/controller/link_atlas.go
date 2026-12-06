package controller

import (
	"context"
	"errors"
	"fmt"
	"gorm.io/gorm"
	"log"
	"net"
	"net/http"
	"sort"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/nezhahq/nezha/model"
	"github.com/nezhahq/nezha/service/latency"
	"github.com/nezhahq/nezha/service/rpc"
	"github.com/nezhahq/nezha/service/singleton"
)

type atlasChoice struct {
	Machine string `json:"machine"`
	ID      uint64 `json:"id"`
	Name    string `json:"name"`
}
type atlasSettings struct {
	Revision uint64 `json:"revision"`
	Enabled  bool   `json:"enabled"`
	model.AtlasGraph
	Choices []atlasChoice `json:"choices"`
}
type atlasReading struct {
	FaultSince int64    `json:"fault_since,omitempty"`
	Status     string   `json:"status"`
	MS         *float64 `json:"ms,omitempty"`
	At         int64    `json:"at,omitempty"`
	Family     string   `json:"family,omitempty"`
}
type atlasPair struct{ from, to string }

type atlasProbe struct {
	faultSince  int64
	cancel      context.CancelFunc
	sourceSlots chan struct{}
	last        atlasReading
}

type atlasProbes struct {
	sync.RWMutex
	active map[atlasPair]*atlasProbe
}

var atlasRuntime atlasProbes
var atlasSlots = make(chan struct{}, 12)
var atlasConfigMu sync.Mutex

func readAtlas() (model.LinkAtlasSetting, error) {
	var row model.LinkAtlasSetting
	err := singleton.DB.Where("id = ?", 1).Limit(1).Find(&row).Error
	return row, err
}
func atlasInventory() map[string]*model.Server {
	out := map[string]*model.Server{}
	singleton.ServerShared.Range(func(_ uint64, s *model.Server) bool {
		if s.UUID != "" {
			out[s.UUID] = s
		}
		return true
	})
	return out
}
func atlasSettingsView(row model.LinkAtlasSetting) *atlasSettings {
	out := &atlasSettings{Revision: row.Revision, Enabled: row.Enabled, AtlasGraph: row.Graph, Choices: []atlasChoice{}}
	out.Levels = row.Graph.LevelNames()
	if out.Nodes == nil {
		out.Nodes = []model.AtlasNode{}
	}
	if out.Links == nil {
		out.Links = []model.AtlasLink{}
	}
	for _, s := range singleton.ServerShared.GetSortedList() {
		if s.UUID != "" {
			out.Choices = append(out.Choices, atlasChoice{s.UUID, s.ID, s.Name})
		}
	}
	return out
}
func getAtlasSettings(c *gin.Context) (*atlasSettings, error) {
	c.Header("Cache-Control", "private, no-store")
	row, err := readAtlas()
	if err != nil {
		return nil, err
	}
	return atlasSettingsView(row), nil
}
func saveAtlasSettings(c *gin.Context) (*atlasSettings, error) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 160<<10)
	var form struct {
		Revision *uint64 `json:"revision"`
		Enabled  *bool   `json:"enabled"`
		model.AtlasGraph
	}
	if err := c.ShouldBindJSON(&form); err != nil || form.Revision == nil || form.Enabled == nil || form.Nodes == nil || form.Links == nil {
		return nil, errors.New("线路配置格式无效")
	}
	atlasConfigMu.Lock()
	defer atlasConfigMu.Unlock()
	row, err := readAtlas()
	if err != nil {
		return nil, err
	}
	if row.Revision != *form.Revision {
		return nil, errors.New("配置已被修改，请重新载入")
	}
	if form.Levels == nil {
		form.Levels = row.Graph.LevelNames()
	}
	if form.ProbeModes == nil && len(row.Graph.ProbeModes) > 0 {
		form.ProbeModes = make(model.AtlasProbeModes)
		for _, n := range form.Nodes {
			if mode := row.Graph.ProbeModes[n.Machine]; mode != "" {
				form.ProbeModes[n.Machine] = mode
			}
		}
	}
	// Older editors omit heading coordinates. Preserve labels that survived and
	// accept a rename in place when the number of levels did not change.
	if form.HeadingPositions == nil && len(row.Graph.HeadingPositions) != 0 {
		old := row.Graph.LevelNames()
		form.HeadingPositions = make(map[int]model.AtlasPosition)
		previous := make(map[string]int, len(old))
		for i, label := range old {
			previous[label] = i
		}
		for i, label := range form.Levels {
			j, found := previous[label]
			if !found {
				if len(old) != len(form.Levels) {
					continue
				}
				j = i
			}
			if p, ok := row.Graph.HeadingPositions[j]; ok {
				form.HeadingPositions[i] = p
			}
		}
	}
	// Older clients and the settings form send topology only. Keep the
	// coordinates of surviving nodes without retaining removed machines.
	if form.Positions == nil {
		form.Positions = make(map[string]model.AtlasPosition)
		for _, n := range form.Nodes {
			if pos, ok := row.Graph.Positions[n.PositionKey()]; ok {
				form.Positions[n.PositionKey()] = pos
			}
		}
	}
	if form.Relays == nil {
		form.Relays = form.AtlasGraph.SurvivingRelays(row.Graph.Relays)
	}
	if form.Colors == nil {
		form.Colors = make(map[string]string)
		for _, l := range form.Links {
			if color := row.Graph.Colors[l.ColorKey()]; color != "" {
				form.Colors[l.ColorKey()] = color
			}
		}
	}
	inventory := atlasInventory()
	if err := form.AtlasGraph.Validate(func(u string) bool { return inventory[u] != nil }); err != nil {
		return nil, err
	}
	row.ID = 1
	row.Revision++
	row.Enabled = *form.Enabled
	row.Graph = form.AtlasGraph
	if err = singleton.DB.Save(&row).Error; err != nil {
		return nil, err
	}
	activateAtlas(row)
	return atlasSettingsView(row), nil
}
func StartLinkAtlas() {
	go func() {
		ticker := time.NewTicker(time.Minute)
		for now := range ticker.C {
			if err := flushAtlasHistory(singleton.DB, now); err != nil {
				log.Printf("link atlas history: %v", err)
			}
		}
	}()
	go func() {
		for {
			atlasConfigMu.Lock()
			row, err := readAtlas()
			if err == nil {
				activateAtlas(row)
			}
			atlasConfigMu.Unlock()
			if err == nil {
				return
			}
			log.Printf("link atlas settings unavailable: %v", err)
			time.Sleep(30 * time.Second)
		}
	}()
}

// One queue per source Agent. Shared links across levels are sampled just once in each direction.
func atlasDirections(links []model.AtlasLink, modes model.AtlasProbeModes) map[string][]string {
	seen := map[atlasPair]bool{}
	out := map[string][]string{}
	for _, link := range links {
		for _, p := range []atlasPair{{link.From.Machine, link.To.Machine}, {link.To.Machine, link.From.Machine}} {
			if !seen[p] && modes.Allows(p.from, p.to) {
				out[p.from] = append(out[p.from], p.to)
				seen[p] = true
			}
		}
	}
	return out
}

// Reconcile by Agent pair. Levels, positions, colors and visual direction do not identify a measurement.
func activateAtlas(row model.LinkAtlasSetting) {
	var links []model.AtlasLink
	if row.Enabled {
		links = row.Graph.Links
	}
	servers, db := singleton.ServerShared, singleton.DB
	atlasRuntime.reconcile(links, row.Graph.ProbeModes, func(ctx context.Context, pair atlasPair) atlasReading {
		return measureAtlas(ctx, servers, db, pair.from, pair.to)
	})
}

func (r *atlasProbes) reconcile(links []model.AtlasLink, modes model.AtlasProbeModes, measure func(context.Context, atlasPair) atlasReading) {
	directions := atlasDirections(links, modes)
	r.Lock()
	defer r.Unlock()
	if r.active == nil {
		r.active = make(map[atlasPair]*atlasProbe)
	}
	sources := make(map[string]chan struct{})
	for pair, p := range r.active {
		sources[pair.from] = p.sourceSlots
	}
	wanted := make(map[atlasPair]bool)
	for src, targets := range directions {
		slots := sources[src]
		if slots == nil {
			slots = make(chan struct{}, 3)
		}
		for _, dst := range targets {
			pair := atlasPair{src, dst}
			wanted[pair] = true
			if r.active[pair] != nil {
				continue
			}
			ctx, cancel := context.WithCancel(context.Background())
			p := &atlasProbe{cancel: cancel, sourceSlots: slots}
			r.active[pair] = p
			go r.run(ctx, pair, p, measure)
		}
	}
	for pair, p := range r.active {
		if !wanted[pair] {
			p.cancel()
			delete(r.active, pair)
		}
	}
}

func (r *atlasProbes) run(ctx context.Context, pair atlasPair, p *atlasProbe, measure func(context.Context, atlasPair) atlasReading) {
	for ctx.Err() == nil {
		select {
		case p.sourceSlots <- struct{}{}:
		case <-ctx.Done():
			return
		}
		select {
		case atlasSlots <- struct{}{}:
		case <-ctx.Done():
			<-p.sourceSlots
			return
		}
		if ctx.Err() != nil {
			<-atlasSlots
			<-p.sourceSlots
			return
		}
		reading := measure(ctx, pair)
		<-atlasSlots
		<-p.sourceSlots
		now := time.Now()
		reading.At = now.UnixMilli()
		r.Lock()
		if r.active[pair] != p {
			r.Unlock()
			return
		}
		reading.FaultSince = p.observeFault(reading.Status, r.active[atlasPair{pair.to, pair.from}], reading.At)
		p.last = reading
		recordAtlasSample(pair.from, pair.to, reading.Status, now)
		r.Unlock()
		timer := time.NewTimer(12 * time.Second)
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
		}
	}
}

// Both directions share a continuous outage until they have both recovered.
// Callers hold the runtime mutex when changing or reading the pair.
func (p *atlasProbe) observeFault(status string, reverse *atlasProbe, now int64) int64 {
	switch status {
	case "offline", "timeout", "agent_timeout", "unreachable", "error":
		if p.faultSince == 0 {
			p.faultSince = now
			if reverse != nil && reverse.faultSince > 0 {
				p.faultSince = reverse.faultSince
			}
		}
	default:
		p.faultSince = 0
	}
	return p.faultSince
}

func atlasAddress(a, b model.IP) (net.IP, string) {
	for _, f := range []struct {
		x, y, name string
		v4         bool
	}{{a.IPv4Addr, b.IPv4Addr, "IPv4", true}, {a.IPv6Addr, b.IPv6Addr, "IPv6", false}} {
		x, y := net.ParseIP(f.x), net.ParseIP(f.y)
		if latency.PublicIP(x) && latency.PublicIP(y) && (x.To4() != nil) == f.v4 && (y.To4() != nil) == f.v4 && !x.Equal(y) {
			return y, f.name
		}
	}
	return nil, ""
}
func measureAtlas(ctx context.Context, servers *singleton.ServerClass, db *gorm.DB, src, dst string) atlasReading {
	lookup := func(uuid string) *model.Server {
		id, ok := servers.UUIDToID(uuid)
		if !ok {
			return nil
		}
		s, ok := servers.Get(id)
		if !ok || s.UUID != uuid {
			return nil
		}
		return s
	}
	a, b := lookup(src), lookup(dst)
	if !rpc.LatencyOnline(a) || !rpc.LatencyOnline(b) {
		return atlasReading{Status: "offline"}
	}
	var rows []model.ServerIPHistory
	if err := db.WithContext(ctx).Select("server_uuid", "current_ip").Where("server_uuid IN ?", []string{src, dst}).Find(&rows).Error; err != nil {
		return atlasReading{Status: "error"}
	}
	ips := map[string]model.IP{}
	for _, r := range rows {
		ips[r.ServerUUID] = r.CurrentIP
	}
	target, family := atlasAddress(ips[src], ips[dst])
	if target == nil {
		return atlasReading{Status: "no_address"}
	}
	sample := rpc.PeerICMP(ctx, a, target)
	return atlasReading{Status: sample.Status, MS: sample.DelayMS, Family: family}
}

type atlasPublicNode struct {
	Position *model.AtlasPosition `json:"position,omitempty"`
	Key      string               `json:"key"`
	Level    int                  `json:"level"`
	ID       uint64               `json:"id"`
	Name     string               `json:"name"`
	Online   bool                 `json:"online"`
	Up       uint64               `json:"up"`
	Down     uint64               `json:"down"`
}
type atlasPublicLink struct {
	Color   string       `json:"color,omitempty"`
	From    string       `json:"from"`
	To      string       `json:"to"`
	Forward atlasReading `json:"forward"`
	Reverse atlasReading `json:"reverse"`
}
type atlasPublic struct {
	Relays           [][]string                  `json:"relays,omitempty"`
	ObservedAt       int64                       `json:"observed_at"`
	HeadingPositions map[int]model.AtlasPosition `json:"heading_positions,omitempty"`
	Levels           []string                    `json:"levels,omitempty"`
	Enabled          bool                        `json:"enabled"`
	Nodes            []atlasPublicNode           `json:"nodes"`
	Links            []atlasPublicLink           `json:"links"`
}

func getLinkAtlas(c *gin.Context) (*atlasPublic, error) {
	c.Header("Cache-Control", "private, no-store")
	row, err := readAtlas()
	if err != nil {
		return nil, err
	}
	out := &atlasPublic{Enabled: row.Enabled, Nodes: []atlasPublicNode{}, Links: []atlasPublicLink{}}
	if !row.Enabled {
		return out, nil
	}
	out.Levels = row.Graph.LevelNames()
	out.HeadingPositions = row.Graph.HeadingPositions
	inv := atlasInventory()
	visible := map[model.AtlasNode]atlasPublicNode{}
	for _, n := range row.Graph.Nodes {
		s := inv[n.Machine]
		if !userCanViewServer(c, s) || (s.HideForDisplay && !callerIsAdmin(c)) {
			continue
		}
		v := atlasPublicNode{Key: fmt.Sprintf("%d-%d", n.Level, s.ID), Level: n.Level, ID: s.ID, Name: s.Name}
		if pos, ok := row.Graph.Positions[n.PositionKey()]; ok {
			v.Position = &pos
		}
		rt := s.RuntimeSnapshot()
		v.Online = s.GetTaskStream() != nil && time.Since(rt.LastActive) <= 30*time.Second
		if v.Online && rt.State != nil {
			v.Up = rt.State.NetOutSpeed
			v.Down = rt.State.NetInSpeed
		}
		visible[n] = v
		out.Nodes = append(out.Nodes, v)
	}
	for _, path := range row.Graph.Relays {
		keys := make([]string, 0, len(path))
		for _, n := range path {
			v, ok := visible[n]
			if !ok {
				break
			}
			keys = append(keys, v.Key)
		}
		if len(keys) == len(path) {
			out.Relays = append(out.Relays, keys)
		}
	}
	sort.SliceStable(out.Nodes, func(i, j int) bool { return out.Nodes[i].Level < out.Nodes[j].Level })
	atlasRuntime.Lock()
	defer atlasRuntime.Unlock()
	now := time.Now()
	out.ObservedAt = now.UnixMilli()
	reading := func(from, to model.AtlasNode, online bool) atlasReading {
		if !row.Graph.ProbeModes.Allows(from.Machine, to.Machine) {
			return atlasReading{Status: "not_enabled"}
		}
		p := atlasRuntime.active[atlasPair{from.Machine, to.Machine}]
		v := atlasReading{Status: "pending"}
		if !online {
			v.Status = "offline"
		} else if p != nil && p.last.At != 0 {
			v = p.last
			if now.Sub(time.UnixMilli(v.At)) > time.Minute {
				v.Status = "stale"
				v.MS = nil
			}
		}
		if p != nil {
			v.FaultSince = p.observeFault(v.Status, atlasRuntime.active[atlasPair{to.Machine, from.Machine}], out.ObservedAt)
		}
		return v
	}
	for _, l := range row.Graph.Links {
		a, ok := visible[l.From]
		b, ok2 := visible[l.To]
		if !ok || !ok2 {
			continue
		}
		online := a.Online && b.Online
		out.Links = append(out.Links, atlasPublicLink{From: a.Key, To: b.Key, Forward: reading(l.From, l.To, online), Reverse: reading(l.To, l.From, online), Color: row.Graph.Colors[l.ColorKey()]})
	}
	return out, nil
}
