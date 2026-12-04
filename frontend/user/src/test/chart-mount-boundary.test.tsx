import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StrictMode, useEffect } from "react";
import { holdDetailCharts } from "@/lib/detail-chart-queue";
import ChartMountBoundary from "@/components/ChartMountBoundary";

afterEach(() => { cleanup(); vi.runAllTimers(); vi.useRealTimers(); });
async function frame() {
 await act(async () => { vi.advanceTimersByTime(17); });
 await act(async () => { vi.advanceTimersByTime(1); });
}
it("mounts one chart per paint and keeps all data after initialization", async () => {
 vi.useFakeTimers();
 const view = render(<><ChartMountBoundary><span>CPU</span></ChartMountBoundary><ChartMountBoundary><span>Memory</span></ChartMountBoundary></>);
 expect(screen.queryByText("CPU")).toBeNull();
 await frame();
 expect(screen.getByText("CPU")).toBeVisible();
 expect(screen.queryByText("Memory")).toBeNull();
 await frame();
 expect(screen.getByText("Memory")).toBeVisible();
 view.rerender(<><ChartMountBoundary><span>CPU 42</span></ChartMountBoundary><ChartMountBoundary><span>Memory 53</span></ChartMountBoundary></>);
 expect(screen.getByText("CPU 42")).toBeVisible();
 expect(screen.getByText("Memory 53")).toBeVisible();
});
it("cancels obsolete queued charts, including StrictMode effect restarts", async () => {
 vi.useFakeTimers();
 const mounted = vi.fn();
 function Old() {useEffect(mounted, []);return <span>old server</span>;}
 const view = render(<StrictMode><ChartMountBoundary key="old"><Old/></ChartMountBoundary></StrictMode>);
 view.rerender(<StrictMode><ChartMountBoundary key="new"><span>new server</span></ChartMountBoundary></StrictMode>);
 await frame(); await frame();
 expect(screen.getByText("new server")).toBeVisible();
 expect(screen.queryByText("old server")).toBeNull();
 expect(mounted).not.toHaveBeenCalled();
});
it("does not deadlock later mounts after leaving during initialization", async () => {
 vi.useFakeTimers();
 const view = render(<ChartMountBoundary><span>leaving</span></ChartMountBoundary>);
 view.unmount();
 await frame();
 render(<ChartMountBoundary><span>returned</span></ChartMountBoundary>);
 await frame();
 expect(screen.getByText("returned")).toBeVisible();
});

it("keeps a pending plot off the main thread during a back press and resumes a cancelled press", async () => {
 vi.useFakeTimers();
 const view = render(<ChartMountBoundary><span>plot</span></ChartMountBoundary>);
 const release = holdDetailCharts();
 await frame();
 expect(screen.queryByText("plot")).toBeNull();
 release(); release();
 await frame();
 expect(screen.getByText("plot")).toBeVisible();
 view.unmount();
});

it("draws an offscreen plot as it approaches the viewport and ignores late observer notifications on return", async () => {
 vi.useFakeTimers();
 const observe = vi.fn(), disconnect = vi.fn();
 let notify: () => void = () => {};
 vi.stubGlobal("IntersectionObserver", class {
  observe = observe;
  disconnect = disconnect;
  constructor(callback: (entries: {isIntersecting: boolean}[]) => void) {
   notify = () => callback([{isIntersecting: true}]);
  }
 });
 const bounds = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
  top: 3000, bottom: 3300, left: 0, right: 400, x: 0, y: 3000, height: 300, width: 400, toJSON() {}
 }));
 try {
  const view = render(<ChartMountBoundary><span>leaving plot</span></ChartMountBoundary>);
  await frame();
  expect(screen.queryByText("leaving plot")).toBeNull();
  expect(observe).toHaveBeenCalledOnce();
  const oldNotify = notify;
  view.unmount();
  oldNotify();
  render(<ChartMountBoundary><span>next plot</span></ChartMountBoundary>);
  notify();
  await frame();
  expect(screen.getByText("next plot")).toBeVisible();
 } finally { bounds.mockRestore(); vi.unstubAllGlobals(); }
});
