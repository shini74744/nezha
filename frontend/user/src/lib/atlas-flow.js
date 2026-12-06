// Use the visible line as the motion path so particles follow edits and zoom.
export function bindAtlasFlow(host, prefix) {
	if (typeof IntersectionObserver === "undefined")
		return { sync() {}, dispose() {} };
	const ns = "http://www.w3.org/2000/svg";
	const element = (name) => document.createElementNS(ns, name);
	const observed = new Set(),
		visible = new Set();
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let serial = 0;
	const pointers = new Set();
	let dense = false,
		busy = false,
		idleTimer = 0;
	const allowed = new Set();
	function update(path) {
		const slot = path.parentElement?.querySelector("[data-flow-slot]");
		if (!slot) return;
		if (
			!visible.has(path) ||
			(dense && (busy || !allowed.has(path))) ||
			reduced.matches ||
			document.hidden
		) {
			if (slot.firstChild) slot.replaceChildren();
			return;
		}
		const key = path.dataset.atlasFlow;
		if (slot.firstChild && slot.getAttribute("data-motion-key") === key) return;
		slot.replaceChildren();
		slot.setAttribute("data-motion-key", key);
		if (!path.id) path.id = prefix + "-path-" + ++serial;
		const length = path.getTotalLength();
		if (!length) return;
		let seed = 0;
		for (const c of key) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
		const duration = Math.max(1.6, Math.min(12, length / (64 + (seed % 28))));
		const count = !dense && length > 425 ? 2 : 1;
		for (let i = 0; i < count; i++) {
			const dot = element("g");
			dot.setAttribute("stroke", "none");
			for (const [radius, fill, opacity] of [
				[5, "currentColor", 0.16],
				[2.9, "currentColor", 0.68],
				[1.35, "white", 1],
			]) {
				const c = element("circle");
				c.setAttribute("r", String(radius));
				c.setAttribute("fill", fill);
				c.setAttribute("opacity", String(opacity));
				dot.append(c);
			}
			const motion = element("animateMotion");
			motion.setAttribute("dur", duration + "s");
			motion.setAttribute("repeatCount", "indefinite");
			motion.setAttribute(
				"begin",
				"-" + duration * ((seed % 997) / 997 + i / count) + "s",
			);
			if (key.endsWith(":reverse")) {
				motion.setAttribute("keyPoints", "1;0");
				motion.setAttribute("keyTimes", "0;1");
				motion.setAttribute("calcMode", "linear");
			}
			const reference = element("mpath");
			reference.setAttribute("href", "#" + path.id);
			motion.append(reference);
			dot.append(motion);
			slot.append(dot);
		}
	}
	const observer = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!observed.has(e.target)) continue;
				if (e.isIntersecting) visible.add(e.target);
				else visible.delete(e.target);
				if (!e.isIntersecting) update(e.target);
			}
			refresh();
		},
		{ root: host },
	);
	function sync() {
		const paths = new Set(host.querySelectorAll("[data-atlas-flow]"));
		dense = paths.size >= 64 || !!host.closest("[data-dense]");
		for (const path of observed)
			if (!paths.has(path)) {
				observer.unobserve(path);
				visible.delete(path);
				observed.delete(path);
				update(path);
			}
		for (const path of paths) {
			if (!observed.has(path)) {
				observed.add(path);
				observer.observe(path);
			}
		}
		refresh();
	}
	function refresh() {
		allowed.clear();
		if (dense && !busy)
			for (const path of visible) {
				allowed.add(path);
				if (allowed.size === 24) break;
			}
		visible.forEach(update);
	}
	function suspend() {
		if (!dense) return;
		clearTimeout(idleTimer);
		if (!busy) {
			busy = true;
			refresh();
		}
	}
	function resume() {
		if (pointers.size || !busy) return;
		clearTimeout(idleTimer);
		idleTimer = setTimeout(() => {
			busy = false;
			refresh();
		}, 120);
	}
	const down = (e) => {
		if (dense) {
			pointers.add(e.pointerId);
			suspend();
		}
	};
	const up = (e) => {
		pointers.delete(e.pointerId);
		resume();
	};
	const wheel = () => {
		suspend();
		resume();
	};
	const blur = () => {
		pointers.clear();
		resume();
	};
	const events = new AbortController();
	const options = { capture: true, passive: true, signal: events.signal };
	host.addEventListener("pointerdown", down, options);
	host.addEventListener("wheel", wheel, options);
	window.addEventListener("pointerup", up, options);
	window.addEventListener("pointercancel", up, options);
	window.addEventListener("blur", blur, options);
	document.addEventListener("visibilitychange", refresh);
	reduced.addEventListener("change", refresh);
	sync();
	return {
		sync,
		dispose() {
			events.abort();
			clearTimeout(idleTimer);
			observer.disconnect();
			document.removeEventListener("visibilitychange", refresh);
			reduced.removeEventListener("change", refresh);
			visible.clear();
			observed.forEach(update);
			observed.clear();
		},
	};
}
