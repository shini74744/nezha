export const atlasNodeWidth = 154;
export const atlasNodeHeight = 74;
export const atlasGridStep = 19;

// Choose the grid column strictly before the text, even when its left edge is on a dot.
export const atlasColumnX = (level) => 38 + 236 * level;
export function atlasGuideColumn(headingX) {
	return (Math.ceil(headingX / atlasGridStep) - 1) * atlasGridStep;
}

// Anchor a heading to its main stack. A single freely moved card should not pull
// the title away from the rest. Break ties consistently across live refreshes.
export function atlasHeadingX(group, automaticX) {
	const counts = new Map();
	let best = automaticX,
		most = 0;
	for (const node of group) {
		const x = node.position?.x ?? automaticX;
		const count = (counts.get(x) ?? 0) + 1;
		counts.set(x, count);
		const distance = Math.abs(x - automaticX),
			bestDistance = Math.abs(best - automaticX);
		if (
			count > most ||
			(count === most &&
				(distance < bestDistance || (distance === bestDistance && x < best)))
		) {
			best = x;
			most = count;
		}
	}
	return best;
}

export function atlasWireState(forward, reverse) {
	const failed = (s) =>
		["offline", "timeout", "agent_timeout", "unreachable", "error"].includes(s);
	if (failed(forward) || failed(reverse)) return "bad";
	const active = [forward, reverse].filter(
		(status) => status !== "not_enabled",
	);
	return active.length > 0 && active.every((status) => status === "ok")
		? "good"
		: "waiting";
}

// Use the earliest failing direction so the color follows one continuous outage.
export function atlasFaultDeadline(forward, reverse) {
	let earliest = Infinity;
	for (const r of [forward, reverse]) {
		if (
			atlasWireState(r?.status, undefined) === "bad" &&
			Number.isFinite(r.fault_since) &&
			r.fault_since > 0
		)
			earliest = Math.min(earliest, r.fault_since);
	}
	return earliest + 10000;
}

export function atlasFlowKey(a, b, onlyReverse = false, relay = false) {
	const dx = b.x - a.x,
		dy = b.y - a.y;
	const reversed =
		!relay &&
		a.level === b.level &&
		dx < -atlasNodeWidth &&
		!(Math.abs(dy) >= atlasNodeHeight && Math.abs(dx) < Math.abs(dy));
	return (
		a.key + ">" + b.key + (reversed !== onlyReverse ? ":reverse" : ":forward")
	);
}

// Nearby ports still need independently selectable cables when nodes are stacked.
function spreadPorts(b, points, x, y, endX, endY) {
	const nearby = points.filter(
		(p) =>
			p.level === b.level &&
			Math.abs(p.x - b.x) < 16 &&
			Math.abs(p.y - b.y) < 18,
	);
	if (nearby.length < 2) return "";
	nearby.sort((p, q) => p.y - q.y || p.x - q.x || p.key.localeCompare(q.key));
	const dx = endX - x,
		dy = endY - y,
		length = Math.hypot(dx, dy);
	const rank =
		nearby.findIndex((p) => p.key === b.key) - (nearby.length - 1) / 2;
	const offset = rank * Math.min(20, 120 / (nearby.length - 1));
	const mx =
		(x + endX) / 2 +
		Math.max(-dx / 4, Math.min(dx / 4, (-offset * dy) / length));
	const my = (y + endY) / 2 + (offset * dx) / length;
	const hx = Math.min(mx - x, endX - mx) / 3,
		hy = (1.5 * hx * dy) / dx;
	return `M ${x} ${y} C ${x + (mx - x) / 3} ${y} ${mx - hx} ${my - hy} ${mx} ${my} C ${mx + hx} ${my + hy} ${endX - (endX - mx) / 3} ${endY} ${endX} ${endY}`;
}
// The incoming and outgoing relay legs have separate sockets. Splitting one
// cubic at its midpoint gives SVG exactly one tangent-aligned direction marker.
export const atlasRelayGutter = 56;
export const atlasRelayChevron = "M-6-3.5l4 3.5-4 3.5M0-3.5l4 3.5-4 3.5";
export function atlasRelayIndex(routes) {
	const segments = new Map(),
		via = new Set();
	for (const path of routes ?? []) {
		for (let i = 1; i < path.length; i++) {
			const key = path[i - 1] + ">" + path[i];
			if (!segments.has(key)) segments.set(key, []);
			segments.get(key).push(path);
			if (i < path.length - 1) via.add(path[i]);
		}
	}
	return { segments, via };
}

// Allocate sockets and outer lanes once per layout. Short legs stay inside long
// ones, and equal spans use the machine key so telemetry order cannot swap them.
function relayBranches(byKey, links, counts) {
	const slots = new Map(),
		outgoing = new Map(),
		incoming = new Map();
	function add(groups, node, leg) {
		if (!groups.has(node)) groups.set(node, []);
		groups.get(node).push(leg);
	}
	for (const { from, to } of links) {
		const key = from + ">" + to,
			a = byKey.get(from),
			b = byKey.get(to);
		if (!counts.has(key) || !a || !b) continue;
		const slot = { lane: 0, leave: 0, enter: 0, fork: false, merge: false };
		slots.set(key, slot);
		const leg = {
			key,
			slot,
			distance: Math.hypot(b.x - a.x, b.y - a.y),
			axis: Math.abs(b.y - a.y) >= Math.abs(b.x - a.x) ? b.y - a.y : b.x - a.x,
		};
		add(outgoing, from, leg);
		add(incoming, to, leg);
	}
	function allocate(groups, leaving) {
		for (const group of groups.values()) {
			if (group.length < 2) continue;
			group.sort(
				(a, b) => a.distance - b.distance || a.key.localeCompare(b.key),
			);
			group.forEach(({ slot, axis }, i) => {
				slot.lane = Math.max(slot.lane, i);
				const offset =
					(1 - (2 * i) / (group.length - 1)) * 8 * (axis < 0 ? -1 : 1);
				if (leaving) {
					slot.leave = offset;
					slot.fork = true;
				} else {
					slot.enter = -offset;
					slot.merge = true;
				}
			});
		}
	}
	allocate(outgoing, true);
	allocate(incoming, false);
	return slots;
}
export function atlasRelayRoute(a, b, slot) {
	const leave = slot?.leave ?? 0,
		enter = slot?.enter ?? 0;
	const gutter = atlasRelayGutter + 40 * (slot?.lane ?? 0);
	const w = atlasNodeWidth,
		h = atlasNodeHeight,
		dx = b.x - a.x,
		dy = b.y - a.y;
	let sx, sy, ex, ey, cx, cy, tx, ty, side;
	if (
		(a.level === b.level && Math.abs(dy) >= Math.abs(dx)) ||
		(a.level !== b.level && Math.abs(dx) < w + 12)
	) {
		side = "right";
		sx = a.x + w + 1;
		ex = b.x + w + 1;
		sy = a.y + h / 2 + 11;
		ey = b.y + h / 2 - 11;
		cx = tx = Math.max(sx, ex) + gutter;
		cy = sy;
		ty = ey;
	} else if (a.level === b.level) {
		side = "bottom";
		sx = a.x + w / 2 + 11 + leave;
		ex = b.x + w / 2 - 11 + enter;
		sy = a.y + h + 1;
		ey = b.y + h + 1;
		cy = ty = Math.max(sy, ey) + gutter;
		cx = sx;
		tx = ex;
	} else {
		const right = dx > 0;
		sx = a.x + (right ? w + 1 : -1);
		ex = b.x + (right ? -1 : w + 1);
		sy = a.y + h / 2 + 11;
		ey = b.y + h / 2 - 11;
		side = "across";
		cx = sx + (ex - sx) / 3;
		tx = ex - (ex - sx) / 3;
		cy = sy;
		ty = ey;
	}
	if (side !== "bottom") {
		sy += leave;
		ey += enter;
		cy = sy;
		ty = ey;
	}
	const hx = (sx + cx) / 2,
		hy = (sy + cy) / 2,
		kx = (tx + ex) / 2,
		ky = (ty + ey) / 2;
	const lx = (hx + (cx + tx) / 2) / 2,
		ly = (hy + (cy + ty) / 2) / 2;
	const rx = (kx + (cx + tx) / 2) / 2,
		ry = (ky + (cy + ty) / 2) / 2;
	const x = (lx + rx) / 2,
		y = (ly + ry) / 2,
		angle = Math.atan2(ry - ly, rx - lx);
	const d =
		"M " +
		sx +
		" " +
		sy +
		" C " +
		hx +
		" " +
		hy +
		" " +
		lx +
		" " +
		ly +
		" " +
		x +
		" " +
		y +
		" C " +
		rx +
		" " +
		ry +
		" " +
		kx +
		" " +
		ky +
		" " +
		ex +
		" " +
		ey;
	return { d, x, y, angle, sx, sy, ex, ey, side };
}
export function installAtlasRelayMarkers(defs, prefix) {
	const ns = "http://www.w3.org/2000/svg";
	for (const [name, d] of [
		["arrow", atlasRelayChevron],
		["socket", "M-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0"],
	]) {
		const id = prefix + "-relay-" + name;
		if (defs.querySelector("#" + id)) continue;
		const marker = document.createElementNS(ns, "marker");
		for (const [attr, value] of Object.entries({
			id,
			markerUnits: "userSpaceOnUse",
			orient: "auto",
			viewBox: "-8 -6 16 12",
			refX: "0",
			refY: "0",
			markerWidth: "16",
			markerHeight: "12",
		}))
			marker.setAttribute(attr, value);
		const glyph = document.createElementNS(ns, "path");
		glyph.setAttribute("d", d);
		glyph.setAttribute("fill", "none");
		glyph.setAttribute("stroke", "#8754d0");
		glyph.style.stroke = "context-stroke";
		glyph.setAttribute("stroke-width", name === "arrow" ? "2.2" : "1.5");
		glyph.setAttribute("stroke-dasharray", "none");
		glyph.setAttribute("stroke-linecap", "round");
		glyph.setAttribute("stroke-linejoin", "round");
		marker.append(glyph);
		defs.append(marker);
	}
}
export function atlasCurve(a, b, points) {
	const w = atlasNodeWidth,
		h = atlasNodeHeight;
	if (a.level === b.level) {
		const dx = b.x - a.x,
			dy = b.y - a.y;
		if (Math.abs(dy) >= h && Math.abs(dx) < Math.abs(dy)) {
			const ax = a.x + w / 2,
				bx = b.x + w / 2;
			const ay = a.y + (dy > 0 ? h : 0),
				by = b.y + (dy > 0 ? 0 : h);
			const blocked = points.some(
				(p) =>
					p.key !== a.key &&
					p.key !== b.key &&
					p.y < Math.max(ay, by) &&
					p.y + h > Math.min(ay, by) &&
					p.x < Math.max(ax, bx) + 4 &&
					p.x + w > Math.min(ax, bx) - 4,
			);
			if (!blocked) {
				const mid = (ay + by) / 2;
				return `M ${ax} ${ay} C ${ax} ${mid} ${bx} ${mid} ${bx} ${by}`;
			}
			const lane = Math.max(a.x, b.x) + w + 48;
			const top = a.y + h / 2,
				bottom = b.y + h / 2;
			return `M ${a.x + w} ${top} C ${lane} ${top} ${lane} ${bottom} ${b.x + w} ${bottom}`;
		}
		if (dx < -w) return atlasCurve(b, a, points);
	}
	const x = a.x + w,
		y = a.y + h / 2,
		x2 = b.x,
		y2 = b.y + h / 2;
	if (x2 > x) {
		if (b.level - a.level > 1) {
			const split = spreadPorts(b, points, x, y, x2, y2);
			if (split) return split;
			const handle = (x2 - x) / 3;
			return `M ${x} ${y} C ${x + handle} ${y} ${x2 - handle} ${y2} ${x2} ${y2}`;
		}
		const mid = (x + x2) / 2;
		return `M ${x} ${y} C ${mid} ${y} ${mid} ${y2} ${x2} ${y2}`;
	}
	const sign = y2 >= y ? 1 : -1;
	const lane =
		b.level === a.level ? (a.y + b.y + h) / 2 : Math.max(a.y, b.y) + h + 17;
	return `M ${x} ${y} C ${x + 38} ${y} ${x + 34} ${lane} ${x + 8} ${lane} H ${x2 - 12} C ${x2 - 40} ${lane} ${x2 - 32} ${y2 - sign * 2} ${x2} ${y2}`;
}

// A moved node can obstruct a line even when it isn't one of its endpoints.
export function createAtlasRouter() {
	let previousRelays = new Map(),
		previousPoints = [],
		layout = {
			paths: new Map(),
			slots: new Map(),
			labels: new Map(),
			right: 0,
			bottom: 0,
		};
	return (points, links, relays) => {
		const { paths } = layout;
		const usage = (key) =>
			relays?.get?.(key)?.length ?? (relays?.has(key) ? 1 : 0);
		const samePositions =
			previousPoints.length === points.length &&
			points.every((p, i) => {
				const old = previousPoints[i];
				return (
					p.key === old.key &&
					p.x === old.x &&
					p.y === old.y &&
					p.level === old.level &&
					p.id === old.id
				);
			});
		if (
			samePositions &&
			links.length === paths.size &&
			links.every((l) => {
				const key = l.from + ">" + l.to;
				return paths.has(key) && (previousRelays.get(key) ?? 0) === usage(key);
			})
		)
			return layout;
		const byKey = new Map(points.map((p) => [p.key, p]));
		const next = new Map(),
			nextRelays = new Map(),
			labels = new Map();
		for (const l of links) {
			const key = l.from + ">" + l.to,
				count = usage(key);
			if (count) nextRelays.set(key, count);
		}
		const slots = relayBranches(byKey, links, nextRelays);
		let right = 0,
			bottom = 0;
		for (const l of links) {
			const a = byKey.get(l.from),
				b = byKey.get(l.to);
			if (!a || !b) continue;
			const key = l.from + ">" + l.to;
			const slot = slots.get(key);
			if (!slot) {
				next.set(
					key,
					samePositions && paths.has(key) && !previousRelays.has(key)
						? paths.get(key)
						: atlasCurve(a, b, points),
				);
				continue;
			}
			const leg = atlasRelayRoute(a, b, slot);
			next.set(key, leg.d);
			right = Math.max(right, leg.x + 12);
			bottom = Math.max(bottom, leg.y + 12);
			const parts = [];
			if (slot.fork && b.id != null) parts.push("→ #" + b.id);
			else if (slot.merge && a.id != null) parts.push("#" + a.id + " →");
			if (nextRelays.get(key) > 1)
				parts.push("共 " + nextRelays.get(key) + " 路");
			if (parts.length) {
				const text = parts.join(" · ");
				const end = leg.side !== "right";
				const inside = !end && (slot.fork || slot.merge) && slot.lane === 0;
				const label = {
					text,
					x: leg.x + (end ? 0 : inside ? -9 : 9),
					y: leg.y + (leg.side === "bottom" ? 16 : end ? -9 : 3),
					anchor: end ? "middle" : inside ? "end" : "start",
					from: l.from,
					to: l.to,
				};
				labels.set(key, label);
				right = Math.max(right, label.x + text.length * 10 + 6);
				bottom = Math.max(bottom, label.y + 6);
			}
		}
		previousRelays = nextRelays;
		previousPoints = points;
		layout = { paths: next, slots, labels, right, bottom };
		return layout;
	};
}
