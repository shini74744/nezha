import { normalize } from "@appearance/site/config";
import { selectBackground } from "@appearance/site/background-config";
import type { EntryWallpaper } from "@appearance/site/entry-wallpaper";

export function prepareEntry(settings: Awaited<Window["atlasEntrySettings"]>) {
	if (document.readyState === "loading" && !document.querySelector(".af-entry")) {
		document.addEventListener("atlas:entry-mounted", () => prepareEntry(settings), { once: true });
		return;
	}
	const frame = document.querySelector<HTMLElement>("#atlas-firstpaint:not([hidden]) .af-entry");
	const raw = settings?.data?.config?.appearance_config;
	if (!frame || !raw || document.querySelector("#root [data-atlas-frame],#root [data-atlas-ready]")) return;
	const config = normalize(raw);
	if (!config.enabled) return;
	const { branding, background, dark } = config.features;
	const logo = frame.querySelector<HTMLImageElement>(".af-site img");
	if (logo && branding.enabled && branding.logo) logo.src = branding.logo;
	if (dark.enabled && (dark.mode === "light" || dark.mode === "dark")) {
		frame.dataset.entryMode = dark.mode;
	}
	if (!background.enabled) return;
	const mobile = /Android|iPhone|iPad|iPod|Windows Phone|Mobi/i.test(navigator.userAgent) || innerWidth < 768;
	const plan = selectBackground(background, mobile, false);
	const index = Math.floor(Math.random() * plan.media.length);
	const media = plan.media[index];
	if (!media) return;
	const element = media.type === "video" ? document.createElement("video") : new Image();
	const loaded = () => element.setAttribute("data-entry-loaded", "");
	if (element instanceof HTMLVideoElement) {
		element.muted = true;
		element.autoplay = true;
		element.playsInline = true;
		element.loop = true;
		element.setAttribute("aria-hidden", "true");
		element.addEventListener("loadeddata", loaded, { once: true });
	} else {
		element.alt = "";
		element.decoding = "async";
		element.fetchPriority = "high";
		element.addEventListener("load", loaded, { once: true });
	}
	element.src = media.src;
	frame.prepend(element);
	window.atlasEntryWallpaper = { key: plan.key + JSON.stringify(plan.media), index, element } satisfies EntryWallpaper;
}
