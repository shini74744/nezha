package model

import (
	"encoding/hex"
	"errors"
	"strconv"
	"strings"
	"unicode/utf8"
)

// Keys use the enrolled UUID so changing a display ID cannot retarget a probe.
type AtlasNode struct {
	Level   int    `json:"level"`
	Machine string `json:"machine"`
}
type AtlasLink struct {
	From AtlasNode `json:"from"`
	To   AtlasNode `json:"to"`
}
type AtlasPosition struct {
	X int `json:"x"`
	Y int `json:"y"`
}

func (n AtlasNode) PositionKey() string { return strconv.Itoa(n.Level) + "/" + n.Machine }
func (l AtlasLink) ColorKey() string    { return l.From.PositionKey() + ">" + l.To.PositionKey() }

type AtlasProbeModes map[string]string

func (m AtlasProbeModes) Allows(source, target string) bool {
	return m[source] != "receive" && m[target] != "send"
}

type AtlasGraph struct {
	Relays           [][]AtlasNode            `json:"relays,omitempty"`
	ProbeModes       AtlasProbeModes          `json:"probe_modes,omitempty"`
	HeadingPositions map[int]AtlasPosition    `json:"heading_positions,omitempty"`
	Colors           map[string]string        `json:"colors,omitempty"`
	Positions        map[string]AtlasPosition `json:"positions,omitempty"`
	Levels           []string                 `json:"levels"`
	Nodes            []AtlasNode              `json:"nodes"`
	Links            []AtlasLink              `json:"links"`
}
type LinkAtlasSetting struct {
	ID       uint `gorm:"primaryKey"`
	Revision uint64
	Enabled  bool
	Graph    AtlasGraph `gorm:"serializer:json;type:text"`
}

// Level indices are part of node identity. Old saved graphs used four implicit columns.
func (g AtlasGraph) LevelNames() []string {
	if g.Levels == nil {
		return []string{"入口", "一级", "二级", "三级"}
	}
	return g.Levels
}

func (g AtlasGraph) Validate(machineExists func(string) bool) error {
	if len(g.Nodes) > 256 || len(g.Links) > 256 {
		return errors.New("最多支持 256 个节点和 256 条连接")
	}
	levels := g.LevelNames()
	if len(levels) == 0 || len(levels) > 256 {
		return errors.New("等级数量须在 1 到 256 之间")
	}
	seen := make(map[string]bool, len(levels))
	for _, label := range levels {
		if label == "" || strings.TrimSpace(label) != label || utf8.RuneCountInString(label) > 48 || seen[label] {
			return errors.New("等级名称须为 1 至 48 个字符且不能重复")
		}
		seen[label] = true
	}
	for level, pos := range g.HeadingPositions {
		if level < 0 || level >= len(levels) || pos.X < 0 || pos.Y < 0 || pos.X > 65535 || pos.Y > 65535 {
			return errors.New("等级标题位置无效")
		}
	}
	nodes := make(map[AtlasNode]bool, len(g.Nodes))
	for _, n := range g.Nodes {
		if n.Level < 0 || n.Level >= len(levels) || strings.TrimSpace(n.Machine) == "" || !machineExists(n.Machine) {
			return errors.New("所选机器已不存在或层级无效")
		}
		if nodes[n] {
			return errors.New("同一层不能重复添加机器")
		}
		nodes[n] = true
	}
	machines := make(map[string]bool, len(nodes))
	for n := range nodes {
		machines[n.Machine] = true
	}
	for machine, mode := range g.ProbeModes {
		if !machines[machine] || (mode != "both" && mode != "send" && mode != "receive") {
			return errors.New("节点检测方向无效")
		}
	}
	validPositions := make(map[string]bool, len(nodes))
	for n := range nodes {
		validPositions[n.PositionKey()] = true
	}
	for key, pos := range g.Positions {
		if !validPositions[key] || pos.X < 0 || pos.Y < 0 || pos.X > 65535 || pos.Y > 65535 {
			return errors.New("节点位置无效")
		}
	}
	links := make(map[AtlasLink]bool, len(g.Links))
	for _, l := range g.Links {
		if !nodes[l.From] || !nodes[l.To] || l.From.Machine == l.To.Machine {
			return errors.New("连接两端必须是已选择的不同机器")
		}
		if links[l] || links[AtlasLink{From: l.To, To: l.From}] {
			return errors.New("同一对节点只需设置一次连接")
		}
		links[l] = true
	}
	validColors := make(map[string]bool, len(links))
	for l := range links {
		validColors[l.ColorKey()] = true
	}
	if len(g.Relays) > 256 {
		return errors.New("最多支持 256 条中转线路")
	}
	for _, path := range g.Relays {
		if !validAtlasRelay(path, links) {
			return errors.New("中转线路包含重复机器或缺少连接")
		}
	}
	for key, color := range g.Colors {
		if !validColors[key] || len(color) != 7 || color[0] != '#' {
			return errors.New("连线颜色无效")
		}
		if _, err := hex.DecodeString(color[1:]); err != nil {
			return errors.New("连线颜色无效")
		}
	}
	return nil
}

func validAtlasRelay(path []AtlasNode, links map[AtlasLink]bool) bool {
	if len(path) < 3 || len(path) > 256 {
		return false
	}
	seen := make(map[string]bool, len(path))
	for i, n := range path {
		if seen[n.Machine] || (i > 0 && !links[AtlasLink{From: path[i-1], To: n}]) {
			return false
		}
		seen[n.Machine] = true
	}
	return true
}

func (g AtlasGraph) SurvivingRelays(paths [][]AtlasNode) [][]AtlasNode {
	links := make(map[AtlasLink]bool, len(g.Links))
	for _, l := range g.Links {
		links[l] = true
	}
	var kept [][]AtlasNode
	for _, p := range paths {
		if validAtlasRelay(p, links) {
			kept = append(kept, p)
		}
	}
	return kept
}

type AtlasSampleBucket struct {
	Slot   int64  `gorm:"primaryKey;autoIncrement:false"`
	Source string `gorm:"primaryKey;autoIncrement:false"`
	Target string `gorm:"primaryKey;autoIncrement:false"`
	Total  int
	OK     int
}
