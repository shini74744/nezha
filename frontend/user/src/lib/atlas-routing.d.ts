type Point = { key: string; id?: number; level: number; x: number; y: number };
type Edge = { from: string; to: string };
export const atlasNodeWidth: 154;
export const atlasNodeHeight: 74;
export const atlasGridStep: 19;
export function atlasHeadingX(
	group: readonly { position?: { x: number } | null }[],
	automaticX: number,
): number;
export function atlasColumnX(level: number): number;
export function atlasGuideColumn(headingX: number): number;
export function atlasWireState(
	forward?: string,
	reverse?: string,
): "bad" | "good" | "waiting";
export function atlasFaultDeadline(
	forward?: { status?: string; fault_since?: number },
	reverse?: { status?: string; fault_since?: number },
): number;
export function atlasFlowKey(
	a: Point,
	b: Point,
	onlyReverse?: boolean,
	relay?: boolean,
): string;
export const atlasRelayGutter: number;
export const atlasRelayChevron: string;
export type RelaySlot = {
	lane: number;
	leave: number;
	enter: number;
	fork: boolean;
	merge: boolean;
};
export function atlasRelayIndex(routes?: string[][]): {
	segments: Map<string, string[][]>;
	via: Set<string>;
};
export function atlasRelayRoute(
	a: Point,
	b: Point,
	slot?: RelaySlot,
): {
	d: string;
	x: number;
	y: number;
	angle: number;
	sx: number;
	sy: number;
	ex: number;
	ey: number;
	side: "right" | "bottom" | "across";
};
export function installAtlasRelayMarkers(
	defs: SVGDefsElement,
	prefix: string,
): void;
export function atlasCurve(
	a: Point,
	b: Point,
	points: readonly Point[],
): string;
export function createAtlasRouter(): (
	points: readonly Point[],
	links: readonly Edge[],
	relays?: {
		has(key: string): boolean;
		get?(key: string): readonly unknown[] | undefined;
	},
) => {
	paths: ReadonlyMap<string, string>;
	slots: ReadonlyMap<string, RelaySlot>;
	labels: ReadonlyMap<
		string,
		{
			text: string;
			x: number;
			y: number;
			anchor: "middle" | "start" | "end";
			from: string;
			to: string;
		}
	>;
	right: number;
	bottom: number;
};
