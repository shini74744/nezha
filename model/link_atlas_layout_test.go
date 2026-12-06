package model

import "testing"

func TestAtlasLayoutUsesNodeIdentityAndExistingEdges(t *testing.T) {
	a, b := AtlasNode{Level: 1, Machine: "one"}, AtlasNode{Level: 1, Machine: "two"}
	wire := AtlasLink{From: a, To: b}
	g := AtlasGraph{Nodes: []AtlasNode{a, b}, Links: []AtlasLink{wire}}
	exists := func(string) bool { return true }
	if err := g.Validate(exists); err != nil {
		t.Fatal(err)
	}
	g.Positions = map[string]AtlasPosition{a.PositionKey(): {X: 0, Y: 65535}}
	g.Colors = map[string]string{wire.ColorKey(): "#5a53bC"}
	if err := g.Validate(exists); err != nil {
		t.Fatal(err)
	}
	for _, color := range []string{"red", "#123", "url(https://example.invalid)", "#12345z"} {
		g.Colors[wire.ColorKey()] = color
		if g.Validate(exists) == nil {
			t.Fatalf("accepted invalid color %q", color)
		}
	}
	g.Colors = nil
	g.Positions[a.PositionKey()] = AtlasPosition{X: -1, Y: 3}
	if g.Validate(exists) == nil {
		t.Fatal("accepted negative coordinate")
	}
	g.Positions = map[string]AtlasPosition{"3/missing": {}}
	if g.Validate(exists) == nil {
		t.Fatal("accepted unknown node position")
	}
	g.Positions = nil
	g.Colors = map[string]string{"unknown": "#8754d0"}
	if g.Validate(exists) == nil {
		t.Fatal("accepted unknown link color")
	}
}
