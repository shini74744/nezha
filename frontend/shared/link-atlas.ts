export const atlasLevels = ["入口", "一级", "二级", "三级"];
export const maxAtlasLevels = 256;
export function nextLevelName(levels: string[]) {
  let number = levels.length;
  while (levels.includes(`第 ${number} 级`)) number++;
  return `第 ${number} 级`;
}
export function levelNameError(levels: string[], name: string, editingLevel?: number) {
  if (editingLevel === undefined && levels.length >= maxAtlasLevels) return "最多支持 256 个等级";
  if (!name.trim() || [...name.trim()].length > 48)
    return "等级名称须为 1 至 48 个字符";
  const occupied = levels.findIndex((label, i) => i !== editingLevel && label === name.trim());
  if (occupied >= 0) return `名称「${levels[occupied]}」已由第 ${occupied} 级使用（从左数第 ${occupied + 1} 列）`;
  return "";
}
export function machineMatches(c: AtlasChoice, query: string) {
  const q = query.trim().toLowerCase();
  return c.name.toLowerCase().includes(q) || ("#" + c.id).includes(q);
}
export type AtlasHop = { level: number; machine: string };
export type AtlasEdge = { from: AtlasHop; to: AtlasHop };
export type AtlasChoice = { machine: string; id: number; name: string };
export type AtlasPosition = { x: number; y: number };
export type AtlasProbeMode = "both" | "send" | "receive";
export type AtlasSettings = {
  relays?: AtlasHop[][];
  probe_modes?: Record<string, AtlasProbeMode>;
  heading_positions?: Record<number, AtlasPosition>;
  colors?: Record<string, string>;
  positions?: Record<string, AtlasPosition>;
  revision: number;
  enabled: boolean;
  levels: string[];
  nodes: AtlasHop[];
  links: AtlasEdge[];
  choices: AtlasChoice[];
};
export const hopKey = (n: AtlasHop) => n.level + "/" + n.machine;
export const edgeKey = (edge: AtlasEdge) => hopKey(edge.from) + ">" + hopKey(edge.to);
export const sameHop = (a: AtlasHop, b: AtlasHop) => hopKey(a) === hopKey(b);
export function setEdge(
  links: AtlasEdge[],
  from: AtlasHop,
  to: AtlasHop,
  enabled: boolean,
) {
  if (from.machine === to.machine) return links;
  const rest = links.filter(
    (l) =>
      !(sameHop(l.from, from) && sameHop(l.to, to)) &&
      !(sameHop(l.from, to) && sameHop(l.to, from)),
  );
  return enabled ? [...rest, { from, to }] : rest;
}

export function connectAtlasTargets(graph: AtlasSettings, sourceKey: string, targetKeys: readonly string[]): AtlasEdge[] {
  const nodes = new Map(graph.nodes.map(n => [hopKey(n), n]));
  const from = nodes.get(sourceKey);
  if (!from || !targetKeys.length) throw Error("请选择要连接的机器");
  const neighbors = new Set<string>();
  for (const link of graph.links) {
    if (sameHop(link.from,from)) neighbors.add(hopKey(link.to));
    if (sameHop(link.to,from)) neighbors.add(hopKey(link.from));
  }
  const additions: AtlasEdge[] = [];
  for(const key of new Set(targetKeys)){
    const to=nodes.get(key);
    if (!to || to.machine===from.machine) throw Error("请选择两台不同机器");
    if (!neighbors.has(key)) additions.push({from,to});
  }
  if (!additions.length) throw Error("所选机器已连接");
  if(graph.links.length+additions.length>256) throw Error("最多支持 256 条连线，请减少所选机器");
  return [...graph.links,...additions];
}

export function insertAtlasRelay(graph: AtlasSettings, wire: string, target: string) {
  const edge = graph.links.find(l => edgeKey(l) === wire);
  const via = graph.nodes.find(n => hopKey(n) === target);
  if (!edge || !via || via.machine === edge.from.machine || via.machine === edge.to.machine)
    throw Error("请选择连线两端以外的中转机器");
  const links = graph.links.filter(l => edgeKey(l) !== wire);
  const colors = {...graph.colors};
  const color = colors[wire];
  delete colors[wire];
  for (const segment of [{from:edge.from,to:via},{from:via,to:edge.to}]) {
    if (links.some(l=>sameHop(l.from,segment.to) && sameHop(l.to,segment.from)))
      throw Error("已有反向连线，请先核对线路方向");
    if (links.some(l=>edgeKey(l)===edgeKey(segment))) continue;
    links.push(segment);
    if(color) colors[edgeKey(segment)] = color;
  }
  if(links.length>256) throw Error("最多支持 256 条连线");
  const indexInPath = (path: AtlasHop[]) => path.findIndex((hop,i) => i+1<path.length && sameHop(hop,edge.from) && sameHop(path[i+1],edge.to));
  const relays = (graph.relays ?? []).map(path => {
    const i=indexInPath(path);
    if(i<0) return path;
    if(path.some(n=>n.machine===via.machine)) throw Error("该机器已经在这条中转线路中");
    return [...path.slice(0,i+1),via,...path.slice(i+1)];
  });
  if (!(graph.relays ?? []).some(path=>indexInPath(path)>=0)) relays.push([edge.from,via,edge.to]);
  if(relays.length>256) throw Error("最多支持 256 条中转线路");
  return {links,colors,relays};
}
