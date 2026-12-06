package controller

import (
	"context"
	"encoding/json"
	"net"
	"testing"
	"time"

	"github.com/nezhahq/nezha/model"
	"github.com/nezhahq/nezha/service/singleton"
	"github.com/stretchr/testify/require"
)

func TestAtlasGraphManyToManyAnyLevelAndSharedProbes(t *testing.T) {
	a := model.AtlasNode{Level: 0, Machine: "a"}
	b := model.AtlasNode{Level: 3, Machine: "b"}
	c := model.AtlasNode{Level: 3, Machine: "c"}
	d := model.AtlasNode{Level: 1, Machine: "d"}
	a2 := model.AtlasNode{Level: 2, Machine: "a"}
	g := model.AtlasGraph{Nodes: []model.AtlasNode{a, b, c, d, a2}, Links: []model.AtlasLink{{From: a, To: b}, {From: a, To: c}, {From: b, To: c}, {From: d, To: b}, {From: c, To: d}, {From: a2, To: b}}}
	exists := func(s string) bool { return s == "a" || s == "b" || s == "c" || s == "d" }
	require.NoError(t, g.Validate(exists))
	dirs := atlasDirections(g.Links, nil)
	require.ElementsMatch(t, []string{"b", "c"}, dirs["a"])
	require.ElementsMatch(t, []string{"a", "c", "d"}, dirs["b"])
	for _, bad := range []model.AtlasLink{{From: b, To: a}, {From: a, To: a2}, {From: d, To: model.AtlasNode{Level: 1, Machine: "unknown"}}} {
		copy := g
		copy.Links = append(append([]model.AtlasLink(nil), g.Links...), bad)
		require.Error(t, copy.Validate(exists))
	}
}
func TestAtlasCustomLevelsPersistAndLegacyClientsKeepThem(t *testing.T) {
	setupServerGroupVisibilityFixture(t)
	t.Cleanup(func() { activateAtlas(model.LinkAtlasSetting{}) })
	require.NoError(t, singleton.DB.AutoMigrate(&model.LinkAtlasSetting{}))
	defaults, err := getAtlasSettings(latencyContext(""))
	require.NoError(t, err)
	require.Equal(t, []string{"入口", "一级", "二级", "三级"}, defaults.Levels)
	labels := append(defaults.Levels, "海外落地", "备用回程")
	a := model.AtlasNode{Level: 0, Machine: "public"}
	b := model.AtlasNode{Level: 5, Machine: "hidden"}
	cfg := atlasSettings{Enabled: true, AtlasGraph: model.AtlasGraph{Levels: labels, Nodes: []model.AtlasNode{a, b}, Links: []model.AtlasLink{{From: a, To: b}}}}
	put := func() (*atlasSettings, error) {
		body, e := json.Marshal(cfg)
		require.NoError(t, e)
		return saveAtlasSettings(latencyContext(string(body)))
	}
	saved, err := put()
	require.NoError(t, err)
	require.Equal(t, labels, saved.Levels)
	public, err := getLinkAtlas(newServerGroupCtx(nil))
	require.NoError(t, err)
	require.Equal(t, labels, public.Levels)
	require.Empty(t, public.Links)
	cfg.Revision = saved.Revision
	cfg.ProbeModes = model.AtlasProbeModes{a.Machine: "send"}
	cfg.HeadingPositions = map[int]model.AtlasPosition{1: {X: 222, Y: 46}}
	cfg.Positions = map[string]model.AtlasPosition{a.PositionKey(): {X: 94, Y: 142}}
	cfg.Colors = map[string]string{cfg.Links[0].ColorKey(): "#8655c7"}
	positioned, err := put()
	require.NoError(t, err)
	cfg.Revision = positioned.Revision
	public, err = getLinkAtlas(newServerGroupCtx(nil))
	require.NoError(t, err)
	require.Equal(t, cfg.HeadingPositions, public.HeadingPositions)
	cfg.ProbeModes = nil
	cfg.HeadingPositions = nil
	cfg.Positions = nil
	cfg.Colors = nil
	cfg.Levels = nil
	legacy, err := put()
	require.NoError(t, err)
	require.Equal(t, labels, legacy.Levels)
	require.Equal(t, cfg.Links, legacy.Links)
	require.Equal(t, positioned.Positions, legacy.Positions)
	require.Equal(t, positioned.Colors, legacy.Colors)
	require.Equal(t, positioned.HeadingPositions, legacy.HeadingPositions)
	require.Equal(t, positioned.ProbeModes, legacy.ProbeModes)
	cfg.Revision = legacy.Revision
	for _, bad := range [][]string{{}, {""}, {"入口", "入口"}, {"入口", " 格 "}, labels[:4]} {
		cfg.Levels = bad
		_, err = put()
		require.Error(t, err)
	}
	row, err := readAtlas()
	require.NoError(t, err)
	require.Equal(t, labels, row.Graph.Levels)
	require.Equal(t, legacy.Revision, row.Revision)
}
func TestAtlasAddressFamilyAndSharedNAT(t *testing.T) {
	a := model.IP{IPv4Addr: "203.0.113.4", IPv6Addr: "2001:db8::1"}
	b := model.IP{IPv4Addr: "203.0.113.5", IPv6Addr: "2001:db8::2"}
	ip, f := atlasAddress(a, b)
	require.Equal(t, "IPv4", f)
	require.True(t, ip.Equal(net.ParseIP(b.IPv4Addr)))
	b.IPv4Addr = a.IPv4Addr
	ip, f = atlasAddress(a, b)
	require.Equal(t, "IPv6", f)
	require.True(t, ip.Equal(net.ParseIP(b.IPv6Addr)))
	b.IPv6Addr = "fd00::7"
	ip, _ = atlasAddress(a, b)
	require.Nil(t, ip)
}
func TestAtlasSaveReloadVisibilityAndRevision(t *testing.T) {
	setupServerGroupVisibilityFixture(t)
	require.NoError(t, singleton.DB.AutoMigrate(&model.LinkAtlasSetting{}))
	_, e := saveAtlasSettings(latencyContext("{}"))
	require.Error(t, e)
	initial, e := getAtlasSettings(latencyContext(""))
	require.NoError(t, e)
	require.Len(t, initial.Choices, 2)
	a := model.AtlasNode{Level: 1, Machine: "public"}
	b := model.AtlasNode{Level: 3, Machine: "hidden"}
	cfg := atlasSettings{AtlasGraph: model.AtlasGraph{Nodes: []model.AtlasNode{a, b}, Links: []model.AtlasLink{{From: a, To: b}}}}
	encoded, e := json.Marshal(cfg)
	require.NoError(t, e)
	got, e := saveAtlasSettings(latencyContext(string(encoded)))
	require.NoError(t, e)
	require.EqualValues(t, 1, got.Revision)
	_, e = saveAtlasSettings(latencyContext(string(encoded)))
	require.Error(t, e)
	row, e := readAtlas()
	require.NoError(t, e)
	cfg.Levels = cfg.AtlasGraph.LevelNames()
	require.Equal(t, cfg.AtlasGraph, row.Graph)
	row.Enabled = true
	require.NoError(t, singleton.DB.Save(&row).Error)
	guest, e := getLinkAtlas(newServerGroupCtx(nil))
	require.NoError(t, e)
	require.Len(t, guest.Nodes, 1)
	require.Empty(t, guest.Links)
	admin, e := getLinkAtlas(newServerGroupCtx(&model.User{Common: model.Common{ID: 1}, Role: model.RoleAdmin}))
	require.NoError(t, e)
	require.Len(t, admin.Nodes, 2)
	require.Len(t, admin.Links, 1)
	require.Equal(t, "offline", admin.Links[0].Forward.Status)
	require.NoError(t, singleton.DB.AutoMigrate(&model.AtlasSampleBucket{}))
	atlasPending.Lock()
	atlasPending.counts = map[atlasBucketKey]atlasCounts{}
	atlasPending.Unlock()
	now := time.Now().Truncate(time.Second)
	for _, status := range []string{"ok", "pending", "no_address", "timeout"} {
		recordAtlasSample("public", "hidden", status, now)
	}
	require.NoError(t, flushAtlasHistory(singleton.DB, now))
	recordAtlasSample("public", "hidden", "ok", now)
	require.NoError(t, flushAtlasHistory(singleton.DB, now))
	history, err := getAtlasHistory(newServerGroupCtx(&model.User{Common: model.Common{ID: 1}, Role: model.RoleAdmin}))
	require.NoError(t, err)
	require.Len(t, history.Lines, 2)
	require.Len(t, history.Lines[0].Hours, 24)
	require.Equal(t, atlasCounts{OK: 2, Total: 3}, history.Lines[0].Hours[23])
	guestHistory, err := getAtlasHistory(newServerGroupCtx(nil))
	require.NoError(t, err)
	require.Empty(t, guestHistory.Lines)
	pub, _ := singleton.ServerShared.Get(1)
	pub.HideForDisplay = true
	guest, e = getLinkAtlas(newServerGroupCtx(nil))
	require.NoError(t, e)
	require.Empty(t, guest.Nodes)
	row.Enabled = false
	require.NoError(t, singleton.DB.Save(&row).Error)
	off, e := getLinkAtlas(newServerGroupCtx(nil))
	require.NoError(t, e)
	require.False(t, off.Enabled)
	require.Empty(t, off.Nodes)
}

func TestAtlasReconcilePreservesExistingMeasurements(t *testing.T) {
	var runtime atlasProbes
	type request struct {
		pair   atlasPair
		ctx    context.Context
		finish chan atlasReading
	}
	starts := make(chan request, 32)
	measure := func(ctx context.Context, p atlasPair) atlasReading {
		next := request{p, ctx, make(chan atlasReading, 1)}
		starts <- next
		select {
		case r := <-next.finish:
			return r
		case <-ctx.Done():
			return atlasReading{Status: "pending"}
		}
	}
	defer runtime.reconcile(nil, nil, measure)
	nextStarts := func(n int) map[atlasPair]request {
		t.Helper()
		got := map[atlasPair]request{}
		for range n {
			select {
			case req := <-starts:
				got[req.pair] = req
			case <-time.After(2 * time.Second):
				t.Fatal("missing measurement")
			}
		}
		return got
	}
	probe := func(pair atlasPair) (*atlasProbe, atlasReading) {
		runtime.RLock()
		defer runtime.RUnlock()
		p := runtime.active[pair]
		if p == nil {
			return nil, atlasReading{}
		}
		return p, p.last
	}
	a := model.AtlasNode{Level: 1, Machine: "a"}
	b := model.AtlasNode{Level: 2, Machine: "b"}
	c := model.AtlasNode{Level: 3, Machine: "c"}
	ab := model.AtlasLink{From: a, To: b}
	ac := model.AtlasLink{From: a, To: c}
	fwd, rev := atlasPair{"a", "b"}, atlasPair{"b", "a"}
	runtime.reconcile([]model.AtlasLink{ab}, nil, measure)
	first := nextStarts(2)
	require.Contains(t, first, fwd)
	require.Contains(t, first, rev)
	value := 7.0
	first[fwd].finish <- atlasReading{Status: "ok", MS: &value}
	require.Eventually(t, func() bool { _, r := probe(fwd); return r.At != 0 }, time.Second, time.Millisecond)
	original, sample := probe(fwd)
	inflight, _ := probe(rev)
	a.Level = 3
	moved := model.AtlasLink{From: b, To: a}
	runtime.reconcile([]model.AtlasLink{ac, moved, ab}, nil, measure)
	extra := nextStarts(2)
	require.Contains(t, extra, atlasPair{"a", "c"})
	require.Contains(t, extra, atlasPair{"c", "a"})
	runtime.reconcile([]model.AtlasLink{moved, ac}, nil, measure)
	originalNow, still := probe(fwd)
	reverseNow, _ := probe(rev)
	require.Same(t, original, originalNow)
	require.Same(t, inflight, reverseNow)
	require.Equal(t, sample, still)
	require.NoError(t, first[rev].ctx.Err())
	first[rev].finish <- atlasReading{Status: "ok", MS: &value}
	require.Eventually(t, func() bool { _, r := probe(rev); return r.At != 0 }, time.Second, time.Millisecond)
	runtime.reconcile([]model.AtlasLink{moved}, nil, measure)
	for _, r := range extra {
		require.ErrorIs(t, r.ctx.Err(), context.Canceled)
	}
	select {
	case req := <-starts:
		t.Fatalf("unexpected new probe %v", req.pair)
	default:
	}
	runtime.reconcile(nil, nil, measure)
	require.ErrorIs(t, first[fwd].ctx.Err(), context.Canceled)
	require.ErrorIs(t, first[rev].ctx.Err(), context.Canceled)
	runtime.reconcile([]model.AtlasLink{ab}, nil, measure)
	_ = nextStarts(2)
	fresh, reading := probe(fwd)
	require.NotSame(t, original, fresh)
	require.Zero(t, reading.At)
}

func TestAtlasContinuousFault(t *testing.T) {
	a, b := &atlasProbe{}, &atlasProbe{}
	require.Equal(t, int64(1000), a.observeFault("timeout", b, 1000))
	require.Equal(t, int64(1000), a.observeFault("unreachable", b, 5000))
	require.Equal(t, int64(1000), b.observeFault("offline", a, 7000))
	require.Zero(t, a.observeFault("ok", b, 9000))
	require.Equal(t, int64(1000), b.observeFault("timeout", a, 11001))
	require.Zero(t, b.observeFault("ok", a, 14000))
	require.Equal(t, int64(20000), a.observeFault("offline", b, 20000))
	require.Zero(t, a.observeFault("stale", b, 80000))
}

func TestAtlasMachineProbeModes(t *testing.T) {
	a, b, c := model.AtlasNode{Level: 1, Machine: "f50"}, model.AtlasNode{Level: 2, Machine: "b"}, model.AtlasNode{Level: 0, Machine: "c"}
	links := []model.AtlasLink{{From: a, To: b}, {From: c, To: a}}
	require.Equal(t, map[string][]string{"f50": {"b", "c"}}, atlasDirections(links, model.AtlasProbeModes{"f50": "send"}))
	require.Equal(t, map[string][]string{"b": {"f50"}, "c": {"f50"}}, atlasDirections(links, model.AtlasProbeModes{"f50": "receive"}))
	require.Equal(t, map[string][]string{"f50": {"c"}}, atlasDirections(links, model.AtlasProbeModes{"f50": "send", "b": "send"}))
}
