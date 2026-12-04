import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

const compactQuery = "(max-width: 767px)";
const isCompact = () => window.matchMedia?.(compactQuery)?.matches ?? false;
function watchWidth(notify: () => void) {
	const query = window.matchMedia?.(compactQuery);
	query?.addEventListener?.("change", notify);
	return () => query?.removeEventListener?.("change", notify);
}

// The single-column grid never stretches a card to a neighbour's height.
// Collect natural sizes in the browser's existing layout pass so scrolling,
// sorting and navigation can all reuse the same intrinsic card heights.
function trackCompactCards(grid: HTMLElement) {
	const sizes = new ResizeObserver(entries => {
		for (const {target, contentRect} of entries) {
			const card = target as HTMLElement;
			if (card.parentElement !== grid || contentRect.height <= 0) continue;
			const value = contentRect.height + "px";
			if (card.style.getPropertyValue("--server-card-content-height") !== value) {
				card.style.setProperty("--server-card-content-height", value);
			}
			card.setAttribute("data-card-sized", "");
		}
	});
	const observe = (node: Node) => {
		if (node instanceof HTMLElement && node.hasAttribute("data-server-card") && node.parentElement === grid) sizes.observe(node);
	};
	for (const card of grid.children) observe(card);
	const children = new MutationObserver(records => {
		for (const record of records) {
			for (const card of record.addedNodes) observe(card);
			for (const card of record.removedNodes) {
				if (card instanceof HTMLElement && card.parentElement !== grid) sizes.unobserve(card);
			}
		}
	});
	children.observe(grid, {childList:true});
	return () => { sizes.disconnect(); children.disconnect(); };
}

// Measure a card at its own height. In the desktop grid its normal used height
// can include space contributed by a taller neighbour in the same row.
export function useServerGridSizing(enabled: boolean) {
	const ref = useRef<HTMLElement>(null);
	const compact = useSyncExternalStore(watchWidth, isCompact, () => false);
	const lastMeasuredWidth = useRef(0);
	useLayoutEffect(() => {
		const grid = ref.current;
		if (!enabled || !grid || !window.CSS?.supports?.("content-visibility", "auto") ||
			typeof ResizeObserver === "undefined") return;
		if (compact) return trackCompactCards(grid);
		const known = new Set<HTMLElement>();
		const pending = new Set<HTMLElement>();
		let disposed = false;
		let idle: number | undefined;
		let lastWidth = grid.clientWidth;
		const resumed = lastMeasuredWidth.current > 0;
		let afterPaint = 0;
		let canMeasure = !resumed;
		const clearSize = (card: HTMLElement) => {
			known.delete(card);
			card.removeAttribute("data-card-sized");
			card.style.removeProperty("--server-card-content-height");
		};
		const cards = () => Array.from(grid.children).filter((el): el is HTMLElement => el instanceof HTMLElement && el.hasAttribute("data-server-card"));
		const run = () => {
			idle = undefined;
			if (disposed || !grid.offsetWidth) return;
			const dirty = Array.from(pending).filter(card => card.parentElement === grid);
			pending.clear();
			if (!dirty.length) return;
			for (const card of dirty) card.setAttribute("data-measuring-card", "");
			const sizes = dirty.map(card => {
				const css = getComputedStyle(card);
				const height = parseFloat(css.height);
				return css.boxSizing === "border-box" ? height - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) - parseFloat(css.borderTopWidth) - parseFloat(css.borderBottomWidth) : height;
			});
			dirty.forEach((card, i) => {
				card.removeAttribute("data-measuring-card");
				if (!(sizes[i] > 0)) return;
				card.style.setProperty("--server-card-content-height", sizes[i] + "px");
				card.setAttribute("data-card-sized", "");
				known.add(card);
			});
		};
		const schedule = () => {
			if (!canMeasure || idle !== undefined || !pending.size || disposed) return;
			idle = window.requestIdleCallback ? window.requestIdleCallback(run, {timeout: 500}) : window.setTimeout(run, 60);
		};
		const invalidate = (card: HTMLElement) => {
			if (card.hasAttribute("data-card-sized")) clearSize(card);
			pending.add(card);
		};
		const all = () => { for (const card of cards()) invalidate(card); schedule(); };
		const widthObserver = new ResizeObserver(() => {
			const width = grid.clientWidth;
			if (width && width !== lastWidth) { lastMeasuredWidth.current = lastWidth = width; all(); }
		});
		widthObserver.observe(grid);
		const observer = new MutationObserver(changes => {
			for (const change of changes) {
				if (change.target === grid) {
					for (const node of change.addedNodes) {
						if (node instanceof HTMLElement && node.parentElement === grid && !known.has(node)) pending.add(node);
					}
					for (const node of change.removedNodes) {
						if (node instanceof HTMLElement && node.parentElement !== grid) { known.delete(node); pending.delete(node); }
					}
				} else {
					const target: Element | null = change.target instanceof Element ? change.target : change.target.parentElement;
					const card: HTMLElement | undefined | null = target?.closest<HTMLElement>("[data-server-card]");
					if (card?.parentElement !== grid) continue;
					// Numeric samples may wrap in customized cards too. Drop their
					// cached size until a fresh natural measurement is available.
					invalidate(card);
				}
			}
			schedule();
		});
		observer.observe(grid, {subtree:true, childList:true, characterData:true});
		const onLoad = (event: Event) => {
			const card = event.target instanceof Element && event.target.closest<HTMLElement>("[data-server-card]");
			if (card && card.parentElement === grid) { invalidate(card); schedule(); }
		};
		grid.addEventListener("load", onLoad, true);
		document.fonts?.addEventListener("loadingdone", all);
		for (const card of cards()) {
			if (lastMeasuredWidth.current !== lastWidth) clearSize(card);
			else if (card.hasAttribute("data-card-sized")) known.add(card);
			pending.add(card);
		}
		lastMeasuredWidth.current = lastWidth;
		if (resumed) {
			// A retained desktop grid already has normal CSS row heights on return.
			// Let the restored viewport paint before validating cached sort sizes.
			afterPaint = requestAnimationFrame(() => {
				afterPaint = requestAnimationFrame(() => { canMeasure = true; schedule(); });
			});
		} else schedule();
		return () => {
			if (afterPaint) cancelAnimationFrame(afterPaint);
			disposed = true;
			if (idle !== undefined) { if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else clearTimeout(idle); }
			widthObserver.disconnect();
			observer.disconnect();
			grid.removeEventListener("load", onLoad, true);
			document.fonts?.removeEventListener("loadingdone", all);
			// Keep measured sizes on retained DOM across a detail visit; the
			// first active layout validates them at the new width before paint.
		};
	}, [enabled, compact]);
	return ref;
}
