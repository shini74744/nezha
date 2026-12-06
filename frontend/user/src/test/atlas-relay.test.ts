import { expect, it } from "vitest";
import {
	edgeKey,
	hopKey,
	insertAtlasRelay,
	connectAtlasTargets,
	type AtlasSettings,
} from "../../../shared/link-atlas";
import { removeLevel } from "@/lib/atlas-level-removal";
const [a, b, c, d] = ["a", "b", "c", "d"].map((machine, level) => ({
	machine,
	level,
}));
const ab = { from: a, to: b },
	ad = { from: a, to: d };
const settings: AtlasSettings = {
	revision: 3,
	enabled: true,
	levels: ["入口", "一", "二", "三"],
	choices: [],
	nodes: [a, b, c, d],
	links: [ab, ad],
	colors: { [edgeKey(ab)]: "#8754d0" },
};
it("splits one link, reuses the existing measurement and keeps the original draft", () => {
	const ac = { from: a, to: c },
		graph = { ...settings, links: [...settings.links, ac] };
	const next = insertAtlasRelay(graph, edgeKey(ab), hopKey(c));
	expect(next.links).toEqual([ad, ac, { from: c, to: b }]);
	expect(next.colors[edgeKey(ad)]).toBeUndefined();
	expect(next.colors[edgeKey({ from: c, to: b })]).toBe("#8754d0");
	expect(next.relays).toEqual([[a, c, b]]);
	expect(graph.links).toHaveLength(3);
	expect(graph.colors?.[edgeKey(ab)]).toBe("#8754d0");
});
it("extends the saved relay in traversal order and migrates grade keys", () => {
	const graph = {
		...settings,
		...insertAtlasRelay(settings, edgeKey(ab), hopKey(c)),
	};
	const next = insertAtlasRelay(graph, edgeKey({ from: c, to: b }), hopKey(d));
	expect(next.relays).toEqual([[a, c, d, b]]);
	const migrated = removeLevel({ ...graph, ...next }, 2, { level: 0 });
	expect(migrated.relays?.[0].map((n) => n.level)).toEqual([0, 0, 2, 1]);
	expect(() =>
		insertAtlasRelay(
			{ ...graph, ...next },
			edgeKey({ from: c, to: d }),
			hopKey(a),
		),
	).toThrow();
});
it("rejects a duplicate physical endpoint and preserves an opposite-direction edge", () => {
	expect(() => insertAtlasRelay(settings, edgeKey(ab), hopKey(a))).toThrow();
	expect(() =>
		insertAtlasRelay(
			{ ...settings, links: [ab, { from: c, to: a }] },
			edgeKey(ab),
			hopKey(c),
		),
	).toThrow(/反向/);
});

it("adds all selected targets once and preserves links in either direction", () => {
	const graph = { ...settings, links: [{ from: c, to: a }] };
	expect(
		connectAtlasTargets(graph, hopKey(a), [
			hopKey(b),
			hopKey(c),
			hopKey(d),
			hopKey(b),
		]),
	).toEqual([...graph.links, { from: a, to: b }, { from: a, to: d }]);
	expect(graph.links).toEqual([{ from: c, to: a }]);
	expect(() =>
		connectAtlasTargets(graph, hopKey(a), [hopKey(b), hopKey(a)]),
	).toThrow();
	expect(() =>
		connectAtlasTargets(graph, hopKey(a), [hopKey(b), "missing"]),
	).toThrow();
});
it("rejects the whole batch if there is only room for part of it", () => {
	const graph = {
		...settings,
		links: Array.from({ length: 255 }, () => ({ from: c, to: a })),
	};
	expect(() =>
		connectAtlasTargets(graph, hopKey(a), [hopKey(b), hopKey(d)]),
	).toThrow(/256/);
	expect(connectAtlasTargets(graph, hopKey(a), [hopKey(b)])).toHaveLength(256);
	expect(graph.links).toHaveLength(255);
});
