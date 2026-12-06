import { memo, useEffect, useId, useRef, type RefObject } from "react";

import "./scroll-zipper.css";

const mobileGrip = "(pointer: coarse) and (max-width: 760px), (pointer: coarse) and (orientation: landscape) and (max-height: 600px) and (max-width: 1000px)";

export default memo(function AtlasScrollZipper({ target, region }: { target: RefObject<HTMLElement | null>; region: "canvas" | "list" } | { target?: undefined; region?: undefined }) {
	const trackRef = useRef<HTMLDivElement>(null);
	const thumbRef = useRef<HTMLDivElement>(null);
	const id = useId();

	useEffect(() => {
		const track = trackRef.current;
		const thumb = thumbRef.current;
		const scroller = target ? target.current : document.scrollingElement;
		if (!track || !thumb || !scroller || !window.matchMedia) return;
		const media = window.matchMedia(target ? "(pointer: fine)" : mobileGrip);

		function connect() {
			if (!track || !thumb || !scroller || !media.matches) return;
			const scrollEvents = target ? scroller : window;
			const currentTop = () => target ? scroller.scrollTop : window.scrollY;
			let range = 0;
			let travel = 0;
			let frame = 0;
			let drag: { id: number; y: number; top: number } | undefined;
			const clamp = (value: number) => Math.min(range, Math.max(0, value));
			const paint = () => {
				frame = 0;
				const progress = range ? clamp(currentTop()) / range : 0;
				track.style.setProperty("--zip-offset", `${(progress * travel).toFixed(2)}px`);
				const percent = String(Math.round(progress * 100));
				if (thumb.getAttribute("aria-valuenow") !== percent) thumb.setAttribute("aria-valuenow", percent);
			};
			const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
			const measure = () => {
				travel = Math.max(0, track.clientHeight - thumb.offsetHeight);
				range = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
				if (target) {
					track.toggleAttribute("data-scrollable", range > 0);
					scroller.toggleAttribute("data-zip-overflow", range > 0);
				}
				thumb.tabIndex = range && travel ? 0 : -1;
				thumb.setAttribute("aria-disabled", String(!(range && travel)));
				schedule();
			};
			const scrollTo = (top: number) => scrollEvents.scrollTo({top: clamp(top), behavior: "instant"});
			const down = (event: PointerEvent) => {
				if (!event.isPrimary || event.button !== 0 || !range || !travel) return;
				drag = { id: event.pointerId, y: event.clientY, top: clamp(currentTop()) };
				thumb.setPointerCapture(event.pointerId);
				thumb.dataset.dragging = "";
			};
			const move = (event: PointerEvent) => {
				if (!drag || event.pointerId !== drag.id || !travel) return;
				// The rail scrolls with the page. A viewport delta avoids feeding that
				// page movement back into the drag on the next pointer event.
				scrollTo(drag.top + (event.clientY - drag.y) * range / travel);
			};
			const end = (event: PointerEvent) => {
				if (event.pointerId !== drag?.id) return;
				drag = undefined;
				delete thumb.dataset.dragging;
			};
			const key = (event: KeyboardEvent) => {
				if (!range || event.altKey || event.ctrlKey || event.metaKey) return;
				const top = currentTop();
				const positions: Record<string, number> = {
					Home: 0, End: range, ArrowDown: top + 40, ArrowUp: top - 40,
					PageDown: top + scroller.clientHeight, PageUp: top - scroller.clientHeight,
					" ": top + (event.shiftKey ? -1 : 1) * scroller.clientHeight,
				};
				const target = positions[event.key];
				if (typeof target !== "number") return;
				event.preventDefault();
				scrollTo(target);
			};
			const jump = (event: PointerEvent) => {
				if (event.target !== track || !event.isPrimary || event.button !== 0 || !travel || !range) return;
				event.preventDefault();
				const y = event.clientY - track.getBoundingClientRect().top - thumb.offsetHeight / 2;
				scrollTo(y * range / travel);
				thumb.focus({preventScroll: true});
				down(event);
			};
			const wheel = (event: WheelEvent) => {
				if (event.ctrlKey || !event.deltaY) return;
				const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientHeight : 1;
				const next = clamp(currentTop() + event.deltaY * unit);
				if (next === currentTop()) return;
				event.preventDefault();
				scrollTo(next);
			};
			if (target) scroller.setAttribute("data-zip-ready", "");
			measure();
			const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
			resize?.observe(track);
			resize?.observe(scroller);
			const content = target ? scroller.firstElementChild : document.body;
			if (content) resize?.observe(content);
			const events = new AbortController();
			const options = {signal: events.signal};
			window.addEventListener("resize", measure, options);
			scrollEvents.addEventListener("scroll", schedule, {...options, passive: true});
			if (target) {
				track.addEventListener("pointerdown", jump, options);
				track.addEventListener("wheel", wheel, {...options, passive: false});
			}
			if (region === "canvas") scroller.addEventListener("keydown", event => {
				// Home resets the camera. Keep vertical navigation on the focused canvas, too.
				if (event.target === scroller && event instanceof KeyboardEvent && event.key !== "Home" && !event.defaultPrevented) key(event);
			}, options);
			thumb.addEventListener("pointerdown", down, options);
			thumb.addEventListener("pointermove", move, options);
			thumb.addEventListener("pointerup", end, options);
			thumb.addEventListener("pointercancel", end, options);
			thumb.addEventListener("lostpointercapture", end, options);
			thumb.addEventListener("keydown", key, options);
			return () => {
				events.abort();
				if (target) {
					scroller.removeAttribute("data-zip-ready");
					scroller.removeAttribute("data-zip-overflow");
					track.removeAttribute("data-scrollable");
				}
				resize?.disconnect();
				if (drag && thumb.hasPointerCapture(drag.id)) thumb.releasePointerCapture(drag.id);
				delete thumb.dataset.dragging;
				cancelAnimationFrame(frame);
			};
		}
		let disconnect = connect();
		const toggle = () => { disconnect?.(); disconnect = connect(); };
		media.addEventListener("change", toggle);
		return () => { disconnect?.(); media.removeEventListener("change", toggle); };
	}, [target, region]);

	return <div className={target ? `atlas-zipper atlas-region-grip atlas-${region}-grip` : "atlas-zipper atlas-page-grip"} ref={trackRef}>
		<svg className="atlas-zip-chain" aria-hidden="true" width="16" height="100%" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
			<defs>
				<pattern id={id + "-meshed"} patternUnits="userSpaceOnUse" width="16" height="6">
					<path d="M4 0v6m8-6v6" opacity=".48" />
					<path d="M4 1h3l1.6 1H10m2 2H9L7.4 5H6" strokeWidth="1.5" />
				</pattern>
				<pattern id={id + "-open"} patternUnits="userSpaceOnUse" width="16" height="6">
					<path d="M2 0v6m12-6v6" opacity=".48" />
					<path d="M2 1h2l1.2 1M14 4h-2l-1.2 1" strokeWidth="1.5" />
				</pattern>
			</defs>
			<rect className="atlas-zip-open" width="16" stroke="none" fill={`url(#${id}-open)`} />
			<rect className="atlas-zip-meshed" width="16" height="100%" stroke="none" fill={`url(#${id}-meshed)`} />
		</svg>
		<div className="atlas-zip-thumb" ref={thumbRef} role="slider" tabIndex={0} aria-label={region === "canvas" ? "画布滚动位置" : region === "list" ? "链路列表滚动位置" : "页面滚动位置"} aria-controls={region === "canvas" ? "atlas-map-viewport" : region === "list" ? "atlas-link-list" : undefined} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
			<svg aria-hidden="true" width="16" height="27" viewBox="0 0 16 27" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
				<path d="M3 1.5h10l-1.4 7.2-2 2.1H6.4l-2-2.1z" fill="var(--a-panel)" />
				<path d="M6.2 4.1h3.6v6.7H6.2z" fill="currentColor" />
				<path fillRule="evenodd" d="M6.2 8.6h3.6l3 11.8a3.6 3.6 0 0 1-3.5 4.4H6.7a3.6 3.6 0 0 1-3.5-4.4zm.1 10.1-.5 2.2h4.4l-.5-2.2z" fill="var(--a-panel)" />
			</svg>
		</div>
	</div>;
});
