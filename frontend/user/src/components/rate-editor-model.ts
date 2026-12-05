import { useEffect, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { readCookie } from "../../../shared/session-renewal";
import { speedEffect } from "@appearance/site/speed-effect";
import { definitions } from "@appearance/site/config";

export const stages = [
  { id: "idle", label: "空闲", out: 0, in: 0 },
  { id: "low", label: "低速", out: 10, in: 8 },
  { id: "medium", label: "中速", out: 30, in: 32 },
  { id: "mediumHigh", label: "中高速", out: 50, in: 52 },
  { id: "high", label: "高速", out: 80, in: 88 },
  { id: "peak", label: "最高速", out: 320, in: 300 },
] as const;
export const fields = [
  { key: "totalFont", label: "字号", min: 8, max: 26, unit: "px" },
  { key: "totalX", label: "左右", min: -40, max: 40, unit: "px" },
  { key: "totalY", label: "上下", min: -24, max: 24, unit: "px" },
  { key: "rateFont", label: "字号", min: 8, max: 26, unit: "px" },
  { key: "rateScale", label: "整体大小", min: 60, max: 150, unit: "%" },
  { key: "rateX", label: "左右", min: -40, max: 40, unit: "px" },
  { key: "rateY", label: "上下", min: -24, max: 24, unit: "px" },
] as const;
type Field = (typeof fields)[number]["key"];
type Layout = Record<Field, number>;
type Device = "desktop" | "mobile";
type Stage = (typeof stages)[number]["id"];
export type Profiles = Record<Device, Record<Stage, Layout>>;
type Change = { device: Device; stage: Stage; before: Layout; after: Layout };
const defaults = definitions.find((d) => d.key === "speed")!.defaults
  .overviewLayout as Profiles;
const mobileQuery = "(max-width:639px)";
function subscribe(fn: () => void) {
  const media = window.matchMedia?.(mobileQuery);
  media?.addEventListener?.("change", fn);
  return () => media?.removeEventListener?.("change", fn);
}
const viewport = () => window.matchMedia?.(mobileQuery)?.matches === true;
export function useRateEditor(
  up: number,
  down: number,
  profiles: Profiles = defaults,
  refresh?: () => Promise<void>,
) {
  const device: Device = useSyncExternalStore(subscribe, viewport, () => false)
    ? "mobile"
    : "desktop";
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<number | "live">("live");
  const [changes, setChanges] = useState<Change[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) {
      setMode("live");
      setChanges([]);
      setMessage("");
    }
  }, [open]);
  const editing = open && !!refresh;
  const liveIndex = Math.max(
    speedEffect(up, "up", true).level,
    speedEffect(down, "down", true).level,
  );
  const stage = stages[editing && mode !== "live" ? mode : liveIndex];
  const activeChange = changes.find(
    (c) => c.device === device && c.stage === stage.id,
  );
  const layout = (editing && activeChange?.after) || profiles[device][stage.id];
  function replace(next: Layout) {
    if (!editing || busy) return;
    setChanges((prev) => {
      const existing = prev.find(
        (c) => c.device === device && c.stage === stage.id,
      );
      const before = existing?.before ?? profiles[device][stage.id];
      const rest = prev.filter((c) => c !== existing);
      return fields.every((f) => before[f.key] === next[f.key])
        ? rest
        : [...rest, { device, stage: stage.id, before, after: next }];
    });
    setMessage("");
  }
  function setValue(key: Field, v: number) {
    const f = fields.find((f) => f.key === key)!;
    if (Number.isFinite(v))
      replace({
        ...layout,
        [key]: Math.min(f.max, Math.max(f.min, Math.round(v))),
      });
  }
  async function save() {
    if (!editing || busy || !changes.length) return;
    setBusy(true);
    try {
      const theme =
        import.meta.env.VITE_THEME_VARIANT === "paper"
          ? "paper-dist"
          : "user-dist";
      const res = await fetch(
        "/api/v1/setting/appearance/network-layout?theme=" + theme,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": readCookie("nz-csrf"),
          },
          body: JSON.stringify({ changes }),
        },
      );
      const body = await res.json();
      if (!res.ok || body?.success !== true)
        throw Error(
          typeof body?.error === "string" ? body.error : "面板未确认保存",
        );
      await refresh();
      setChanges([]);
      setMessage("布局已保存到面板");
      try {
        localStorage.setItem("ddnezha:appearance-updated", String(Date.now()));
      } catch {
        /* storage is optional */
      }
    } catch (err) {
      setMessage(
        "保存失败：" + (err instanceof Error ? err.message : "请重试"),
      );
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  function download() {
    const result = structuredClone(profiles);
    for (const c of changes) result[c.device][c.stage] = c.after;
    const data = {
      format: "ddnezha-network-layout",
      version: 1,
      baseline: "overview-totals-20261204",
      positions: "offset-from-baseline-px",
      editedStages: changes.map((c) => c.device + "." + c.stage),
      profiles: result,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "network-card-layout.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  const style = {
    "--edit-tx": layout.totalX + "px",
    "--edit-ty": layout.totalY + "px",
    "--edit-scale": String(layout.rateScale / 100),
    "--edit-rx": layout.rateX + "px",
    "--edit-ry": layout.rateY + "px",
  } as CSSProperties;
  return {
    device,
    open: editing,
    setOpen,
    mode,
    setMode,
    stage,
    layout,
    style,
    setValue,
    save,
    download,
    message,
    busy,
    dirty: changes.length > 0,
    reset: () => replace(defaults[device][stage.id]),
    up: editing && mode !== "live" ? stage.out * 1048576 : up,
    down: editing && mode !== "live" ? stage.in * 1048576 : down,
  };
}
export type Editor = ReturnType<typeof useRateEditor>;
