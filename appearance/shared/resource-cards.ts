export const resourceCardKeys = ["connections", "averageCpu", "memoryUsage", "diskUsage"] as const;
export type ResourceCardKey = typeof resourceCardKeys[number];
type CardOptions = { enabled: boolean; [key: string]: unknown };

export function resourceCardOrder(value: unknown): ResourceCardKey[] {
	if (!Array.isArray(value)) return [...resourceCardKeys];
	const ordered = value.filter((key, index): key is ResourceCardKey =>
		resourceCardKeys.includes(key) && value.indexOf(key) === index);
	return [...ordered, ...resourceCardKeys.filter(key => !ordered.includes(key))];
}

export function visibleResourceCards(options?: CardOptions) {
	if (options?.enabled === false) return [];
	return resourceCardOrder(options?.order).filter(key => options?.[key] !== false);
}
