export type AtlasView = { scale: number; x: number; y: number };
export function bindAtlasViewport(
	host: HTMLElement,
	board: HTMLElement,
	scope: HTMLElement,
	cancelEdit?: () => void,
): {
	snapshot(): AtlasView;
	active(): boolean;
	dispose(): void;
};
