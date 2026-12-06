import {
	atlasCurve,
	atlasRelayRoute,
	atlasRelayChevron,
	type RelaySlot,
	atlasNodeWidth,
	atlasNodeHeight,
} from "@/lib/atlas-routing";

type Point = { key: string; level: number; x: number; y: number };

// Limit paint to the visible viewport on large graphs. The normal SVG stays
// mounted for hit testing and is revealed again when the draft takes over.
export function startGroupDrag(
	board: HTMLElement,
	points: Point[],
	level: number,
	slots: ReadonlyMap<string, RelaySlot>,
) {
	const svg = board.querySelector<SVGSVGElement>(".atlas-wires")!;
	const viewport = board.closest<HTMLElement>(".atlas-scroll")!;
	const members = new Set(
		points.filter((p) => p.level === level).map((p) => p.key),
	);
	const cards = Array.from(
		board.querySelectorAll<HTMLElement>("[data-atlas-node]"),
	).filter((el) => members.has(el.dataset.atlasNode!));
	const wires = Array.from(svg.querySelectorAll<SVGGElement>("g[data-from]"));
	const canvas = document.createElement("canvas");
	const ctx =
		wires.length >= 48 &&
		typeof Path2D !== "undefined" &&
		typeof CanvasRenderingContext2D !== "undefined" &&
		typeof CanvasRenderingContext2D.prototype.roundRect === "function"
			? canvas.getContext("2d")
			: null;
	const chevron = ctx ? new Path2D(atlasRelayChevron) : null;
	const scale = Number(board.dataset.scale || 1);
	const boardRect = board.getBoundingClientRect(),
		view = viewport.getBoundingClientRect();
	const left = (view.left + viewport.clientLeft - boardRect.left) / scale,
		top = (view.top + viewport.clientTop - boardRect.top) / scale;
	const ratio = Math.min(devicePixelRatio, 2);
	const edges = wires.map((group) => {
		const stroke = group.querySelector<SVGPathElement>(".atlas-stroke")!;
		const from = group.dataset.from!,
			to = group.dataset.to!;
		const shape = stroke.getAttribute("d") ?? "";
		const style = ctx ? getComputedStyle(stroke) : null;
		return {
			from,
			to,
			slot: slots.get(from + ">" + to),
			changed: members.has(from) || members.has(to),
			shape,
			paths: Array.from(
				group.querySelectorAll<SVGPathElement>(":scope > path"),
			),
			cached: ctx ? new Path2D(shape) : null,
			color: style?.stroke ?? "",
			weight: parseFloat(style?.strokeWidth ?? "1.6"),
			alpha: ctx ? Number(getComputedStyle(group).opacity) : 1,
			dash:
				!style || style.strokeDasharray === "none"
					? []
					: style.strokeDasharray.split(/[ ,]+/).map(parseFloat),
		};
	});
	const layer = svg.querySelector<SVGGElement>("g[data-from]")?.parentElement;
	const maskRects = Array.from(
		svg.querySelectorAll<SVGRectElement>("[data-cutout]"),
	).filter((r) => members.has(r.dataset.cutout!));
	const originalDisplay = svg.style.visibility;
	if (ctx) {
		canvas.setAttribute("aria-hidden", "true");
		canvas.width = Math.ceil(viewport.clientWidth * ratio);
		canvas.height = Math.ceil(viewport.clientHeight * ratio);
		Object.assign(canvas.style, {
			position: "absolute",
			pointerEvents: "none",
			left: left + "px",
			top: top + "px",
			width: viewport.clientWidth / scale + "px",
			height: viewport.clientHeight / scale + "px",
		});
		board.insertBefore(canvas, svg);
		svg.style.visibility = "hidden";
	} else if (layer instanceof SVGElement) {
		layer.style.clipPath = "none";
		layer.style.mask = "url(#atlas-card-silhouettes)";
	}
	for (const el of cards) el.dataset.moving = "";
	board.dataset.groupMoving = "";
	function paint(dx: number, dy: number) {
		for (const el of cards)
			el.style.transform = "translate(" + dx + "px," + dy + "px)";
		const moved = points.map((p) =>
			members.has(p.key) ? { ...p, x: p.x + dx, y: p.y + dy } : p,
		);
		const byKey = new Map(moved.map((p) => [p.key, p]));
		if (ctx) {
			ctx.setTransform(
				scale * ratio,
				0,
				0,
				scale * ratio,
				-left * scale * ratio,
				-top * scale * ratio,
			);
			ctx.clearRect(
				left,
				top,
				canvas.width / (scale * ratio),
				canvas.height / (scale * ratio),
			);
		} else
			for (const rect of maskRects)
				rect.setAttribute("transform", "translate(" + dx + " " + dy + ")");
		for (const e of edges) {
			const a = byKey.get(e.from),
				b = byKey.get(e.to);
			if (!a || !b) continue;
			const relay = e.slot ? atlasRelayRoute(a, b, e.slot) : null;
			const shape = e.changed ? (relay?.d ?? atlasCurve(a, b, moved)) : e.shape;
			if (ctx) {
				ctx.strokeStyle = e.color;
				ctx.lineWidth = e.weight;
				ctx.globalAlpha = e.alpha;
				ctx.setLineDash(e.dash);
				ctx.stroke(e.changed ? new Path2D(shape) : e.cached!);
				if (relay && chevron) {
					ctx.save();
					ctx.setLineDash([]);
					ctx.lineWidth = 1.5;
					ctx.beginPath();
					for (const [x, y] of [
						[relay.sx, relay.sy],
						[relay.ex, relay.ey],
					]) {
						ctx.moveTo(x + 2, y);
						ctx.arc(x, y, 2, 0, Math.PI * 2);
					}
					ctx.stroke();
					ctx.translate(relay.x, relay.y);
					ctx.rotate(relay.angle);
					ctx.lineWidth = 2.2;
					ctx.lineCap = "round";
					ctx.lineJoin = "round";
					ctx.stroke(chevron);
					ctx.restore();
				}
			} else if (e.changed) {
				for (const p of e.paths) p.setAttribute("d", shape);
			}
		}
		if (ctx) {
			ctx.globalAlpha = 1;
			ctx.globalCompositeOperation = "destination-out";
			ctx.beginPath();
			for (const p of moved) {
				ctx.moveTo(p.x + 10, p.y);
				ctx.roundRect(p.x, p.y, atlasNodeWidth, atlasNodeHeight, 10);
			}
			ctx.fill();
			ctx.globalCompositeOperation = "source-over";
		}
	}
	return {
		paint,
		dispose() {
			delete board.dataset.groupMoving;
			for (const el of cards) {
				el.style.removeProperty("transform");
				delete el.dataset.moving;
			}
			if (ctx) {
				svg.style.visibility = originalDisplay;
				canvas.remove();
			} else {
				if (layer instanceof SVGElement) {
					layer.style.removeProperty("clip-path");
					layer.style.removeProperty("mask");
				}
				for (const rect of maskRects) rect.removeAttribute("transform");
				for (const e of edges)
					if (e.changed) for (const p of e.paths) p.setAttribute("d", e.shape);
			}
		},
	};
}
