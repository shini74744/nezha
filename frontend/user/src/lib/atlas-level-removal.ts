import {
	edgeKey,
	hopKey,
	levelNameError,
	type AtlasHop,
	type AtlasSettings,
	type AtlasPosition,
} from "../../../shared/link-atlas";

export type LevelDestination = { level: number } | { name: string };

export function removeLevel(
	draft: AtlasSettings,
	source: number,
	destination?: LevelDestination,
) {
	if (!Number.isInteger(source) || source < 0 || source >= draft.levels.length)
		throw Error("请选择要删除的等级");
	if (destination && "name" in destination) {
		const name = destination.name.trim();
		const error = levelNameError(draft.levels, name, source);
		if (error) throw Error(error);
		if (draft.levels[source] === name)
			throw Error("请输入与原等级不同的新名称");
		// Reuse the retiring column. All node keys and manual placements remain valid.
		return {
			...draft,
			levels: draft.levels.map((label, i) => (i === source ? name : label)),
		};
	}
	const target = destination?.level;
	if (draft.levels.length === 1) throw Error("星图至少需要一个等级");
	if (
		target !== undefined &&
		(!Number.isInteger(target) ||
			target === source ||
			target < 0 ||
			target >= draft.levels.length)
	)
		throw Error("请选择其他等级");
	if (target === undefined && draft.nodes.some((n) => n.level === source))
		throw Error("请先选择迁移目标");
	const remap = (node: AtlasHop) => {
		const level = node.level === source ? target! : node.level;
		return { ...node, level: level - Number(level > source) };
	};
	const nodes = draft.nodes.map(remap);
	if (new Set(nodes.map(hopKey)).size !== nodes.length)
		throw Error("目标等级已包含同一台机器，请选择其他等级或新建等级");
	const links = draft.links.map((link) => ({
		from: remap(link.from),
		to: remap(link.to),
	}));
	const positions: Record<string, AtlasPosition> = {},
		colors: Record<string, string> = {};
	draft.nodes.forEach((old, i) => {
		const pos = draft.positions?.[hopKey(old)];
		if (pos && old.level !== source) positions[hopKey(nodes[i])] = pos;
	});
	draft.links.forEach((old, i) => {
		const color = draft.colors?.[edgeKey(old)];
		if (color) colors[edgeKey(links[i])] = color;
	});
	const heading_positions = Object.fromEntries(
		Object.entries(draft.heading_positions ?? {})
			.filter(([index]) => Number(index) !== source)
			.map(([index, pos]) => [
				Number(index) - Number(Number(index) > source),
				pos,
			]),
	);
	return {
		...draft,
		heading_positions,
		relays: draft.relays?.map((path) => path.map(remap)),
		levels: draft.levels.filter((_, i) => i !== source),
		nodes,
		links,
		positions,
		colors,
	};
}
