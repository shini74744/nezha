// Used by both the first paint and the interactive topology.
export function bindAtlasViewport(host, board, scope, cancelEdit) {
	const space = board.parentElement;
	const pointers = new Map();
	const cleanup = new AbortController();
	const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
	let scale = 1,
		padX = 0,
		padY = 0,
		drag = null,
		pinch = null;
	let frame = 0,
		next = null,
		blockClick = false;
	let viewWhenHidden = { scale: 1, x: 0, y: 0 };
	function snapshot() {
		if (!extent || !host.clientWidth || !host.clientHeight)
			return viewWhenHidden;
		return {
			scale,
			x: (host.scrollLeft - padX) / scale,
			y: (host.scrollTop - padY) / scale,
		};
	}
	let extent = "";
	function render(view) {
		viewWhenHidden = view;
		if (
			!host.clientWidth ||
			!host.clientHeight ||
			(!extent && getComputedStyle(board).position !== "absolute")
		)
			return;
		scale = clamp(view.scale, 0.5, 2);
		padX = Math.round(host.clientWidth * 0.72);
		padY = Math.round(host.clientHeight * 0.72);
		const signature = [
			padX,
			padY,
			board.offsetWidth,
			board.offsetHeight,
			scale,
		].join("/");
		if (extent !== signature) {
			extent = signature;
			space.style.width =
				Math.ceil(board.offsetWidth * scale + 2 * padX) + "px";
			space.style.height =
				Math.ceil(board.offsetHeight * scale + 2 * padY) + "px";
			board.style.left = padX + "px";
			board.style.top = padY + "px";
			board.style.transform = "scale(" + scale + ")";
			board.dataset.scale = String(scale);
			space.style.setProperty("--atlas-scale", String(scale));
			space.style.setProperty("--atlas-origin-x", padX + "px");
			space.style.setProperty("--atlas-origin-y", padY + "px");

			const reset = scope.querySelector('[data-atlas-view="reset"]');
			if (reset) reset.textContent = Math.round(scale * 100) + "%";
			for (const [action, disabled] of [
				["in", scale >= 2],
				["out", scale <= 0.5],
			]) {
				const button = scope.querySelector(
					'[data-atlas-view="' + action + '"]',
				);
				if (button) button.disabled = disabled;
			}
		}
		host.scrollLeft = padX + view.x * scale;
		host.scrollTop = padY + view.y * scale;
	}
	function queue(view) {
		next = view;
		if (!frame) frame = requestAnimationFrame(flush);
	}
	function flush() {
		cancelAnimationFrame(frame);
		frame = 0;
		if (next) {
			const view = next;
			next = null;
			render(view);
		}
	}
	function relative(x, y) {
		const r = host.getBoundingClientRect();
		return { x: x - r.left - host.clientLeft, y: y - r.top - host.clientTop };
	}
	function zoomAt(view, value, from, to = from) {
		const s = clamp(value, 0.5, 2);
		return {
			scale: s,
			x: view.x + from.x / view.scale - to.x / s,
			y: view.y + from.y / view.scale - to.y / s,
		};
	}
	function zoomButton(action) {
		flush();
		const current = snapshot(),
			center = { x: host.clientWidth / 2, y: host.clientHeight / 2 };
		render(
			action === "reset"
				? { scale: 1, x: 0, y: 0 }
				: zoomAt(
						current,
						Math.round((scale + (action === "in" ? 0.25 : -0.25)) * 100) / 100,
						center,
					),
		);
	}
	const on = (el, type, fn, options = {}) =>
		el.addEventListener(type, fn, { ...options, signal: cleanup.signal });
	on(scope, "click", (e) => {
		const b = e.target.closest?.("[data-atlas-view]");
		if (b) zoomButton(b.dataset.atlasView);
	});
	on(
		host,
		"wheel",
		(e) => {
			if (drag || pinch || e.deltaY === 0) return;
			e.preventDefault();
			const view = next ?? snapshot(),
				point = relative(e.clientX, e.clientY);
			const dy =
				e.deltaY *
				(e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? host.clientHeight : 1);
			queue(
				zoomAt(
					view,
					view.scale * Math.exp(-clamp(dy, -240, 240) * 0.002),
					point,
				),
			);
		},
		{ passive: false },
	);
	on(host, "keydown", (e) => {
		if (e.target !== host) return;
		const action = {
			"+": "in",
			"=": "in",
			"-": "out",
			0: "reset",
			Home: "reset",
		}[e.key];
		if (action) {
			e.preventDefault();
			zoomButton(action);
		}
	});
	const midpoint = (a, b) => relative((a.x + b.x) / 2, (a.y + b.y) / 2);
	const distance = (a, b) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
	function capture(id) {
		if (host.hasPointerCapture(id)) return;
		try {
			host.setPointerCapture(id);
		} catch {}
	}
	function down(e) {
		if (e.button !== 0 && e.button !== 1) return;
		const point = { x: e.clientX, y: e.clientY };
		pointers.set(e.pointerId, point);
		if (pointers.size === 2 && e.pointerType === "touch") {
			flush();
			cancelEdit?.();
			drag = null;
			const [a, b] = pointers.values();
			pinch = {
				view: snapshot(),
				origin: midpoint(a, b),
				distance: distance(a, b),
			};
			blockClick = true;
			host.dataset.panning = "";
			for (const id of pointers.keys()) capture(id);
			e.preventDefault();
			e.stopPropagation();
			return;
		}
		if (pointers.size !== 1) return;
		blockClick = false;
		const control = e.target.closest?.("button,[role=button],a,input,select,[data-atlas-label-control]");
		const editing = board.hasAttribute("data-editing");
		if (control && (editing || !board.contains(control)) && e.button !== 1)
			return;
		flush();
		drag = { id: e.pointerId, point, view: snapshot(), moved: false };
		if (!control) capture(e.pointerId);
		if (e.button === 1) e.preventDefault();
	}
	function move(e) {
		if (!pointers.has(e.pointerId)) return;
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pinch) {
			if (pointers.size >= 2) {
				const [a, b] = pointers.values();
				queue(
					zoomAt(
						pinch.view,
						(pinch.view.scale * distance(a, b)) / pinch.distance,
						pinch.origin,
						midpoint(a, b),
					),
				);
			}
		} else if (drag?.id === e.pointerId) {
			const dx = e.clientX - drag.point.x,
				dy = e.clientY - drag.point.y;
			if (!drag.moved && Math.hypot(dx, dy) < 4) return;
			if (!drag.moved) {
				cancelEdit?.();
				capture(e.pointerId);
				host.dataset.panning = "";
			}
			drag.moved = true;
			blockClick = true;
			queue({
				scale: drag.view.scale,
				x: drag.view.x - dx / drag.view.scale,
				y: drag.view.y - dy / drag.view.scale,
			});
		} else return;
		e.preventDefault();
		e.stopPropagation();
	}
	function end(e) {
		if (!pointers.delete(e.pointerId)) return;
		if (pinch || drag?.moved) {
			flush();
			e.stopPropagation();
		}
		if (pinch && pointers.size < 2) {
			pinch = null;
			const remaining = pointers.entries().next().value;
			drag = remaining
				? {
						id: remaining[0],
						point: remaining[1],
						view: snapshot(),
						moved: true,
					}
				: null;
		} else if (drag?.id === e.pointerId) drag = null;
		if (!pinch && !drag?.moved) delete host.dataset.panning;
	}
	on(host, "pointerdown", down, { capture: true });
	on(host, "pointermove", move, { capture: true });
	on(host, "pointerup", end, { capture: true });
	on(host, "pointercancel", end, { capture: true });
	on(host, "lostpointercapture", (e) => {
		if (e.target === host) end(e);
	});
	on(host, "pointerleave", (e) => {
		if (!host.hasPointerCapture(e.pointerId) && !e.buttons) end(e);
	});
	on(
		host,
		"click",
		(e) => {
			if (blockClick) {
				blockClick = false;
				e.preventDefault();
				e.stopPropagation();
			}
		},
		{ capture: true },
	);
	on(
		host,
		"contextmenu",
		(e) => {
			if (pinch || drag?.moved) {
				e.preventDefault();
				e.stopPropagation();
			}
		},
		{ capture: true },
	);
	on(window, "blur", () => {
		flush();
		pointers.clear();
		drag = null;
		pinch = null;
		delete host.dataset.panning;
	});
	on(host, "atlas:restore", (e) => {
		if (e.detail) render(e.detail);
	});
	render({ scale: 1, x: 0, y: 0 });
	const size = new ResizeObserver(() => {
		flush();
		render(snapshot());
	});
	size.observe(host);
	size.observe(board);
	return {
		snapshot: () => {
			flush();
			return snapshot();
		},
		active: () => pointers.size > 0,
		dispose: () => {
			cleanup.abort();
			size.disconnect();
			cancelAnimationFrame(frame);
			pointers.clear();
			delete host.dataset.panning;
		},
	};
}
