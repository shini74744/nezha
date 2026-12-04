import { describe, expect, it, vi, afterEach } from "vitest";
import { smoothSmallHistory, startPeakTask } from "@/lib/network-peak-task";
import type { ResultItem } from "@/lib/network-peak-data";

const data = Array.from({length: 300}, (_, i) => ({
	created_at: i,
	delay: i === 18 ? 2000 : 8,
	loss: i % 5,
}));

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("network peak history", () => {
	it("preserves the original first ten samples, losses and raw outliers", () => {
		const result = smoothSmallHistory(data, ["delay"]);
		expect(result.slice(0, 10)).toEqual(data.slice(0, 10));
		expect(result[18]).toEqual({created_at: 18, delay: 8, loss: 3});
		expect(data[18].delay).toBe(2000);
	});

	it("preserves missing samples when their entire window is empty", () => {
		const sparse = Array.from({length: 25}, (_, i) =>
			i === 0 ? {created_at: i, delay: 6} : {created_at: i}) as ResultItem[];
		const result = smoothSmallHistory(sparse, ["delay"]);
		expect(result[10].delay).toBe(6);
		expect(result[11]).not.toHaveProperty("delay");
	});

	it("completes with the same values if worker startup is blocked", async () => {
		vi.stubGlobal("Worker", class { constructor() { throw new Error("blocked"); } });
		const result = await new Promise<ResultItem[]>(resolve => startPeakTask(data, ["delay"], resolve));
		expect(result).toEqual(smoothSmallHistory(data, ["delay"]));
	});

	it("cancels before dispatch and terminates work when the view changes", () => {
		vi.useFakeTimers();
		const post = vi.fn(), terminate = vi.fn(), done = vi.fn();
		vi.stubGlobal("Worker", class { postMessage = post; terminate = terminate; });
		startPeakTask(data, ["delay"], done)();
		vi.runAllTimers();
		expect(post).not.toHaveBeenCalled();
		const cancel = startPeakTask(data, ["delay"], done);
		vi.runAllTimers();
		cancel();
		expect(post).toHaveBeenCalledTimes(1);
		expect(terminate).toHaveBeenCalledTimes(1);
		expect(done).not.toHaveBeenCalled();
	});
});
