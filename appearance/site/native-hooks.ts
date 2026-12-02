import { useEffect, useState } from "react";
export function useMedia(query: string) {
	const [matches, setMatches] = useState(
		() => window.matchMedia(query).matches,
	);
	useEffect(() => {
		const m = window.matchMedia(query);
		const update = () => setMatches(m.matches);
		update();
		m.addEventListener("change", update);
		return () => m.removeEventListener("change", update);
	}, [query]);
	return matches;
}
export function isTouchDevice() {
	return (
		/Mobi|Android|iPhone|iPad|iPod|Windows Phone/i.test(navigator.userAgent) ||
		(/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 0)
	);
}
export function usePastScrollThreshold(threshold: number, enabled = true) {
	const [past, setPast] = useState(() => window.scrollY > threshold);
	useEffect(() => {
		if (!enabled) return;
		let frame = 0;
		let previous: boolean | undefined;
		const update = () => {
			if (!frame)
				frame = requestAnimationFrame(() => {
					frame = 0;
					const next = window.scrollY > threshold;
					if (next !== previous) setPast(next);
					previous = next;
				});
		};
		window.addEventListener("scroll", update, { passive: true });
		update();
		return () => {
			window.removeEventListener("scroll", update);
			cancelAnimationFrame(frame);
		};
	}, [enabled, threshold]);
	return past;
}
