import { describe, expect, it } from "vitest";
import { atlasFaultDeadline, atlasWireState } from "@/lib/atlas-routing";
import {
	atlasCurve,
	atlasRelayRoute,
	atlasRelayIndex,
	atlasFlowKey,
	atlasHeadingX,
	createAtlasRouter,
} from "@/lib/atlas-routing";

const upper = { key: "a", level: 1, x: 32, y: 40 };
const blocker = { key: "b", level: 1, x: 32, y: 145 };
const lower = { key: "c", level: 1, x: 32, y: 250 };
const nodes = [upper, blocker, lower];
const ac = { from: "a", to: "c" };
const ab = { from: "a", to: "b" };

describe("atlas wire routing", () => {
	it("keeps paths across fresh speed and latency samples", () => {
		const route = createAtlasRouter();
		const first = route(nodes, [ac]);
		const sample = nodes.map((n) => ({ ...n, up: 1500 }));
		const links = [{ ...ac, forward: { ms: 9 } }];
		expect(route(sample, links)).toBe(first);
	});
	it("reroutes a peer link when a third node moves out of its way", () => {
		const route = createAtlasRouter();
		const detour = route(nodes, [ac]).paths.get("a>c");
		const straight = route(
			[upper, { ...blocker, x: 332 }, lower],
			[ac],
		).paths.get("a>c");
		expect(straight).toBe("M 109 114 C 109 182 109 182 109 250");
		expect(detour).not.toBe(straight);
		expect(route(nodes, [ac]).paths.get("a>c")).toBe(detour);
	});
	it("handles edge replacement, removal and re-addition with fixed node positions", () => {
		const route = createAtlasRouter();
		const initial = route(nodes, [ac]);
		expect([...route(nodes, [ab]).paths.keys()]).toEqual(["a>b"]);
		expect(route(nodes, []).paths.size).toBe(0);
		expect(route(nodes, [ac]).paths.get("a>c")).toBe(initial.paths.get("a>c"));
	});
});

describe("relay legs", () => {
	it("enters and leaves a stacked intermediate card through separate outside sockets", () => {
		const first = atlasRelayRoute(upper, blocker),
			second = atlasRelayRoute(blocker, lower);
		expect(first.ex).toBe(second.sx);
		expect(first.ey).toBeLessThan(second.sy);
		for (const leg of [first, second]) {
			expect(leg.x).toBeGreaterThan(leg.sx + 30);
			expect(leg.angle).toBeCloseTo(Math.PI / 2);
			expect(leg.d.match(/ C /g)).toHaveLength(2);
		}
	});
	it("orients horizontal and backward relay arrows from source to receiver", () => {
		const right = { ...lower, x: 400, y: upper.y };
		const peer = atlasRelayRoute(right, upper);
		expect(peer.y).toBeGreaterThan(peer.sy);
		expect(Math.cos(peer.angle)).toBeLessThan(0);
		expect(atlasFlowKey(right, upper, false, true)).toMatch(/forward$/);
		expect(atlasFlowKey(right, upper, true, true)).toMatch(/reverse$/);
		const across = atlasRelayRoute({ ...right, level: 3 }, upper);
		expect(across.sx).toBeLessThan(right.x);
		expect(across.ex).toBeGreaterThan(upper.x);
		expect(Math.cos(across.angle)).toBeLessThan(0);
	});
	it("updates only the changed route classification with stationary nodes", () => {
		const route = createAtlasRouter(),
			edges = [ac, ab],
			old = route(nodes, edges),
			relay = new Set(["a>b"]);
		const next = route(nodes, edges, relay);
		expect(next.paths.get("a>b")).toBe(atlasRelayRoute(upper, blocker).d);
		expect(next.paths.get("a>b")).not.toBe(old.paths.get("a>b"));
		expect(next.paths.get("a>c")).toBe(old.paths.get("a>c"));
		expect(route(nodes, edges, new Set(relay))).toBe(next);
		expect(route(nodes, edges).paths.get("a>b")).toBe(old.paths.get("a>b"));
	});
});

describe("branched relay routes", () => {
	const stack = [75, 76, 77, 122].map((id, i) => ({
		key: String(id),
		id,
		level: 0,
		x: 32,
		y: 50 + 112 * i,
	}));
	const edges = [
		{ from: "75", to: "76" },
		{ from: "76", to: "77" },
		{ from: "76", to: "122" },
	];
	const paths = [
		["75", "76", "77"],
		["75", "76", "122"],
	];
	it("separates short and long legs, marks destinations and counts the shared trunk once", () => {
		const route = createAtlasRouter(),
			index = atlasRelayIndex(paths);
		const layout = route(stack, edges, index.segments);
		const near = atlasRelayRoute(stack[1], stack[2], layout.slots.get("76>77"));
		const far = atlasRelayRoute(stack[1], stack[3], layout.slots.get("76>122"));
		expect(far.x - near.x).toBeGreaterThanOrEqual(28);
		expect(near.sy - far.sy).toBeGreaterThanOrEqual(12);
		expect(layout.labels.get("75>76")?.text).toBe("共 2 路");
		expect(layout.labels.get("76>77")?.text).toBe("→ #77");
		expect(layout.labels.get("76>122")?.text).toBe("→ #122");
		expect(layout.right).toBeGreaterThan(far.x + 35);
		expect(
			route(
				stack,
				[...edges].reverse(),
				atlasRelayIndex([...paths].reverse()).segments,
			),
		).toBe(layout);
		const reduced = route(
			stack,
			edges.slice(0, 2),
			atlasRelayIndex(paths.slice(0, 1)).segments,
		);
		expect(reduced.labels.size).toBe(0);
		expect(reduced.paths.get("76>77")).toBe(
			atlasRelayRoute(stack[1], stack[2]).d,
		);
	});
	it("separates incoming ports when routes merge and reuses a single shared exit", () => {
		const edges = [
			{ from: "75", to: "77" },
			{ from: "76", to: "77" },
			{ from: "77", to: "122" },
		];
		const relay = atlasRelayIndex([
			["75", "77", "122"],
			["76", "77", "122"],
		]);
		const layout = createAtlasRouter()(stack, edges, relay.segments);
		expect(layout.slots.get("75>77")?.enter).not.toBe(
			layout.slots.get("76>77")?.enter,
		);
		expect(layout.labels.get("75>77")?.text).toBe("#75 →");
		expect(layout.labels.get("77>122")?.text).toBe("共 2 路");
	});
});
describe("skip-level links", () => {
	const source = { key: "s", level: 1, x: 274, y: 318.5 };
	const targets = Array.from({ length: 12 }, (_, i) => ({
		key: "t" + i,
		level: 3,
		x: 746,
		y: 161 + i * 105,
	}));
	it("fans out from the source across an empty column", () => {
		const points = [source, ...targets];
		for (const target of targets) {
			const endY = target.y + 37;
			expect(atlasCurve(source, target, points)).toBe(
				`M 428 355.5 C 534 355.5 640 ${endY} 746 ${endY}`,
			);
		}
	});
	it("separates overlapping destination ports while retaining both endpoints", () => {
		const target = { ...targets[0], y: 1211 };
		const neighbor = {
			...target,
			key: "other",
			x: target.x - 1,
			y: target.y + 2,
		};
		const points = [source, target, neighbor];
		const get = (n: typeof target) =>
			atlasCurve(source, n, points).split(" ").map(Number);
		const one = get(target),
			two = get(neighbor);
		expect(Math.hypot(one[8] - two[8], one[9] - two[9])).toBeGreaterThan(16);
		expect(one.slice(-2)).toEqual([target.x, target.y + 37]);
		expect(two.slice(-2)).toEqual([neighbor.x, neighbor.y + 37]);
	});
	it("keeps the cable continuous behind intervening cards", () => {
		const target = targets[5];
		const middle = { key: "middle", level: 2, x: 540, y: 455 };
		expect(atlasCurve(source, target, [source, target, middle])).toBe(
			atlasCurve(source, target, [source, target]),
		);
	});
});

describe("atlas level headings", () => {
	const stack = (...xs: number[]) => xs.map((x) => ({ position: { x } }));
	it("anchors each occupied column after removing a level without shifting nodes", () => {
		expect(
			[[], stack(266, 266), stack(741, 741, 741), stack(988)].map((nodes, i) =>
				atlasHeadingX(nodes, 38 + i * 236),
			),
		).toEqual([38, 266, 741, 988]);
	});
	it("keeps the main stack aligned when one machine is moved, regardless of update order", () => {
		const group = stack(560, 741, 741);
		expect(atlasHeadingX(group, 510)).toBe(741);
		expect(atlasHeadingX(group.reverse(), 510)).toBe(741);
		expect(atlasHeadingX([{}, {}, ...stack(741)], 510)).toBe(510);
		expect(atlasHeadingX(stack(480, 540), 510)).toBe(480);
		expect(atlasHeadingX(stack(540, 480), 510)).toBe(480);
	});
});

describe("atlas outage timing", () => {
	it("keeps the earliest active fault and ignores stale readings", () => {
		expect(
			atlasFaultDeadline(
				{ status: "timeout", fault_since: 5000 },
				{ status: "offline", fault_since: 6200 },
			),
		).toBe(15000);
		expect(
			atlasFaultDeadline(
				{ status: "ok", fault_since: 5000 },
				{ status: "stale", fault_since: 6200 },
			),
		).toBe(Infinity);
		expect(atlasWireState("timeout", "ok")).toBe("bad");
		expect(atlasWireState("pending", "ok")).toBe("waiting");
	});
});
