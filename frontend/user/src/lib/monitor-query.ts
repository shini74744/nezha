import { queryOptions } from "@tanstack/react-query";
import { fetchMonitor, type MonitorPeriod } from "./nezha-api";

export const MONITOR_REFRESH_INTERVAL = 10000;
const MONITOR_REQUEST_TIMEOUT = 30000;

async function readMonitor(serverId: number, period: MonitorPeriod, signal: AbortSignal) {
	const controller = new AbortController();
	const cancel = () => controller.abort();
	if (signal.aborted) cancel();
	else signal.addEventListener("abort", cancel, { once: true });
	let timedOut = false;
	const timer = setTimeout(() => { timedOut = true; cancel(); }, MONITOR_REQUEST_TIMEOUT);
	try {
		return await fetchMonitor(serverId, period, controller.signal);
	} catch (error) {
		if (timedOut) throw new DOMException("Network history timed out", "TimeoutError");
		throw error;
	} finally {
		clearTimeout(timer);
		signal.removeEventListener("abort", cancel);
	}
}

// Entry preloading and the visible chart share one cache/in-flight request.
// Fresh prefetched data must not immediately trigger a second identical read.
export function monitorQueryOptions(serverId: number, period: MonitorPeriod) {
	return queryOptions({
		queryKey: ["monitor", serverId, period],
		queryFn: ({ signal }) => readMonitor(serverId, period, signal),
		staleTime: MONITOR_REFRESH_INTERVAL,
		retry: (failures, error) => error.name !== "TimeoutError" && failures < 1,
	});
}
