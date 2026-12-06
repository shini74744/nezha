import { useEffect, useState } from "react";
import { fetcher, FetcherMethod } from "@/api/api";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

import {
  atlasLevels,
  nextLevelName,
  levelNameError,
  maxAtlasLevels,
  machineMatches,
  hopKey as id,
  sameHop as same,
  setEdge,
  type AtlasHop as Hop,
  type AtlasSettings as Config,
} from "../../../shared/link-atlas";
const url = "/api/v1/setting/link-atlas";
export default function LinkAtlasSettings() {
  const [config, setConfig] = useState<Config | null>(null);
  const [level, setLevel] = useState(1);
  const [levelName, setLevelName] = useState<string | null>(null);
  const [nameError, setNameError] = useState("");
  const [edit, setEdit] = useState<Hop | null>(null);
  const [direction, setDirection] = useState<"from" | "to">("to");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    setError("");
    fetcher<Config>(FetcherMethod.GET, url, undefined, ac.signal)
      .then((v) => {
        if (!ac.signal.aborted) {
          setConfig(v);
          setLevel(1);
          setLevelName(null);
          setNameError("");
          setDirty(false);
          setEdit(null);
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(String(e.message || e));
      });
    return () => ac.abort();
  }, [reload]);
  if (!config)
    return (
      <div className="p-4">
        {error || "正在加载"}{" "}
        {error && <Button onClick={() => setReload((n) => n + 1)}>重试</Button>}
      </div>
    );
  const cfg = config;
  const levels = cfg.levels ?? atlasLevels;
  const names = new Map(
    cfg.choices.map((c) => [c.machine, c.name + " · #" + c.id]),
  );
  const change = (v: Partial<Config>) => {
    setConfig({ ...cfg, ...v });
    setDirty(true);
  };
  function addLevel() {
    if (levelName === null) return;
    const name = levelName.trim();
    const error = levelNameError(levels, name);
    setNameError(error);
    if (error) return;
    change({ levels: [...levels, name] });
    setLevel(levels.length);
    setQuery("");
    setLevelName(null);
  }
  function toggleMachine(h: Hop) {
    if (cfg.nodes.some((n) => same(n, h))) {
      change({
        nodes: cfg.nodes.filter((n) => !same(n, h)),
        links: cfg.links.filter((e) => !same(e.from, h) && !same(e.to, h)),
      });
      if (edit && same(edit, h)) setEdit(null);
    } else {
      change({ nodes: [...cfg.nodes, h] });
      setEdit(h);
    }
  }
  function toggleLink(other: Hop) {
    if (!edit) return;
    const wanted =
      direction === "to"
        ? { from: edit, to: other }
        : { from: other, to: edit };
    const exists = cfg.links.some(
      (e) => same(e.from, wanted.from) && same(e.to, wanted.to),
    );
    change({ links: setEdge(cfg.links, wanted.from, wanted.to, !exists) });
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const saved = await fetcher<Config>(FetcherMethod.PUT, url, {
        revision: cfg.revision,
        enabled: cfg.enabled,
        levels,
        nodes: cfg.nodes,
        links: cfg.links,
      });
      setConfig(saved);
      setDirty(false);
      toast.success("链路星图已保存");
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-4 rounded-lg border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 font-medium">
          <Switch
            checked={cfg.enabled}
            onCheckedChange={(enabled) => change({ enabled })}
          />
          启用链路星图与 Agent 互测
        </label>
        <Button disabled={!dirty || busy || levelName !== null} onClick={save}>
          {busy ? "保存中…" : "保存线路"}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        先按层级选择机器，再为机器勾选上级或下级。支持多个对端、同级和跨级连接。每条连接由两端
        Agent 分别测量。
      </p>
      {error && (
        <div role="alert" className="flex items-center gap-2 text-destructive">
          {error}
          <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
            重新载入配置
          </Button>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="min-w-0 space-y-2">
          <h3 className="font-medium">选择各层机器</h3>
          <div className="flex flex-wrap gap-1">
            {levels.map((l, i) => (
              <Button
                key={l}
                size="sm"
                variant={level === i ? "default" : "outline"}
                aria-pressed={level === i}
                onClick={() => {
                  setLevel(i);
                  setQuery("");
                }}
              >
                {l}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={levels.length >= maxAtlasLevels || levelName !== null}
              onClick={() => {
                setLevelName(nextLevelName(levels));
                setNameError("");
              }}
            >
              ＋ 添加等级
            </Button>
          </div>
          {levelName !== null && (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="新等级名称"
                autoFocus
                className="w-36 max-w-full"
                value={levelName}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  setLevelName(e.target.value);
                  setNameError("");
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLevel();
                  }
                  if (e.key === "Escape") setLevelName(null);
                }}
              />
              <Button type="button" size="sm" onClick={addLevel}>
                确认添加
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setLevelName(null)}
              >
                取消添加
              </Button>
              {nameError && (
                <span role="alert" className="text-sm text-destructive">
                  {nameError}
                </span>
              )}
            </div>
          )}
          <Input
            aria-label="搜索机器"
            placeholder="搜索机器名或编号"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="max-h-64 overflow-y-auto overscroll-contain rounded-md border p-1">
            {cfg.choices
              .filter((c) => machineMatches(c, query))
              .map((c) => {
                const h = { level, machine: c.machine };
                return (
                  <label
                    key={c.machine}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={cfg.nodes.some((n) => same(n, h))}
                      onChange={() => toggleMachine(h)}
                    />
                    {names.get(c.machine)}
                  </label>
                );
              })}
          </div>
        </section>
        <section className="min-w-0 space-y-2">
          <h3 className="font-medium">设置上下级</h3>
          <select
            aria-label="配置机器"
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            value={edit ? id(edit) : ""}
            onChange={(e) =>
              setEdit(cfg.nodes.find((n) => id(n) === e.target.value) ?? null)
            }
          >
            <option value="">选择已加入星图的机器</option>
            {cfg.nodes.map((n) => (
              <option key={id(n)} value={id(n)}>
                {levels[n.level]} · {names.get(n.machine) ?? "已移除机器"}
              </option>
            ))}
          </select>
          {edit && (
            <>
              <div className="flex flex-wrap items-center gap-1">
                {(["from", "to"] as const).map((d) => (
                  <Button
                    key={d}
                    size="sm"
                    variant={direction === d ? "default" : "outline"}
                    aria-pressed={direction === d}
                    onClick={() => setDirection(d)}
                  >
                    {d === "to" ? "下级机器" : "上级机器"}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => toggleMachine(edit)}
                >
                  移出星图
                </Button>
              </div>
              <div className="max-h-64 overflow-y-auto overscroll-contain rounded-md border p-1">
                {cfg.nodes
                  .filter((n) => n.machine !== edit.machine)
                  .map((n) => {
                    const other = direction === "to" ? "from" : "to";
                    const checked = cfg.links.some(
                      (e) => same(e[direction], n) && same(e[other], edit),
                    );
                    return (
                      <label
                        key={id(n)}
                        className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLink(n)}
                        />
                        {levels[n.level]} ·{" "}
                        {names.get(n.machine) ?? "已移除机器"}
                      </label>
                    );
                  })}
              </div>
            </>
          )}
        </section>
      </div>
      <p className="text-sm text-muted-foreground">
        {cfg.nodes.length} 个节点 · {cfg.links.length} 条双向测量链路
      </p>
    </fieldset>
  );
}
