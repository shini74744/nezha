import type { MouseEvent } from "react";

export function isDesktopMouse({ nativeEvent }: MouseEvent<HTMLButtonElement>) {
	const pointer = "pointerType" in nativeEvent ? nativeEvent.pointerType : undefined;
	return (
		(!pointer || pointer === "mouse") &&
		window.matchMedia("(hover: hover) and (pointer: fine)").matches
	);
}

export function handleRocketContextMenu(
	event: MouseEvent<HTMLButtonElement>,
	getScrollAreas?: () => HTMLElement[],
) {
	if (event.button !== 2 || !isDesktopMouse(event)) return;

	event.preventDefault();
	const page = document.scrollingElement ?? document.documentElement;
	window.scrollTo({ top: page.scrollHeight, behavior: "instant" });
	for (const area of getScrollAreas?.() ?? []) {
		if (area.scrollTop > 0) {
			area.scrollTo({ top: area.scrollHeight, behavior: "instant" });
		}
	}
}
