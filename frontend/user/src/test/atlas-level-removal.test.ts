import { describe, expect, it } from "vitest";
import { removeLevel } from "@/lib/atlas-level-removal";
import {
	edgeKey,
	hopKey,
	levelNameError,
	type AtlasSettings,
} from "../../../shared/link-atlas";

function settings(): AtlasSettings {
	const nodes = [0, 1, 3].map((level, i) => ({ level, machine: "host" + i }));
	const links = [
		{ from: nodes[0], to: nodes[1] },
		{ from: nodes[1], to: nodes[2] },
	];
	return {
		levels: ["入口", "一级", "二级", "落地"],
		nodes,
		links,
		enabled: true,
		revision: 9,
		choices: [],
		positions: Object.fromEntries(
			nodes.map((n, i) => [hopKey(n), { x: i * 9, y: 80 }]),
		),
		colors: Object.fromEntries(links.map((l) => [edgeKey(l), "#8754d0"])),
	};
}
describe("星图删除等级", () => {
	it("删除空列保留节点手动位置、连线、颜色", () => {
		const original = settings(),
			next = removeLevel(original, 2);
		expect(next.levels).toEqual(["入口", "一级", "落地"]);
		expect(next.nodes.map((n) => n.level)).toEqual([0, 1, 2]);
		expect(next.positions?.["2/host2"]).toEqual({ x: 18, y: 80 });
		expect(next.colors?.["1/host1>2/host2"]).toBe("#8754d0");
		expect(original).toEqual(settings());
	});
	it.each([0, 3])("迁移到已有等级 %i，更新端点和颜色", (target) => {
		const original = settings(),
			next = removeLevel(original, 1, { level: target });
		const mapped = target === 0 ? 0 : 2;
		expect(next.nodes.map((n) => n.level)).toEqual([0, mapped, 2]);
		expect(next.links).toEqual([
			{ from: next.nodes[0], to: next.nodes[1] },
			{ from: next.nodes[1], to: next.nodes[2] },
		]);
		expect(next.positions?.[mapped + "/host1"]).toBeUndefined();
		expect(next.positions?.["2/host2"]).toBeDefined();
		expect(Object.keys(next.colors ?? {})).toEqual(next.links.map(edgeKey));
	});
	it("迁入新等级只更换原列名称，保留全部坐标", () => {
		const before = settings(),
			next = removeLevel(before, 1, { name: " 新中继 " });
		expect(next).toEqual({
			...before,
			levels: ["入口", "新中继", "二级", "落地"],
		});
	});
	it("非空等级需要选目标并拒绝节点冲突和重名", () => {
		const before = settings();
		expect(() => removeLevel(before, 1)).toThrow("迁移目标");
		expect(() => removeLevel(before, 1, { level: 1 })).toThrow("其他等级");
		expect(() => removeLevel(before, 1, { name: "入口" })).toThrow("第 0 级");
		before.nodes.push({ level: 3, machine: "host1" });
		const copy = structuredClone(before);
		expect(() => removeLevel(before, 1, { level: 3 })).toThrow("同一台机器");
		expect(before).toEqual(copy);
	});
	it("最后一个等级或已达上限时也能新建并迁入", () => {
		const before = settings();
		before.levels = ["唯一"];
		before.nodes = before.nodes.slice(0, 1);
		before.links = [];
		expect(() => removeLevel(before, 0)).toThrow("至少需要一个等级");
		expect(removeLevel(before, 0, { name: "新入口" }).levels).toEqual([
			"新入口",
		]);
		const full = Array.from({ length: 256 }, (_, i) => String(i));
		expect(levelNameError(full, "新入口", 0)).toBe("");
		expect(levelNameError(full, "新入口")).toContain("256");
		expect(levelNameError(full, "0", 0)).toBe("");
	});
});
