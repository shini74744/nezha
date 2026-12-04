import { useCallback, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { loadNetworkChart, loadServerDetailChart, loadServerNetworkSection, loadServerConnectivity, loadServerNetworkInsight, loadBGPTopology } from "@/lib/detail-modules";
import { monitorQueryOptions } from "@/lib/monitor-query";
import { connectivityQueryOptions, insightQueryOptions } from "@/lib/detail-result-query";
import { loginUserQueryOptions, useLoginClient } from "@/hooks/use-login-user";

interface SecondaryPanes { connectivity?: boolean; bgp?: boolean; streaming?: boolean }
function whenIdle(work: () => void) {
	if (typeof window.requestIdleCallback === "function") {
		const id = window.requestIdleCallback(work);
		return () => window.cancelIdleCallback(id);
	}
	const id = setTimeout(work, 50);
	return () => clearTimeout(id);
}

export function usePrimaryDetailPreload(serverId?: number, { connectivity = false, bgp = false, streaming = false }: SecondaryPanes = {}) {
	const client = useQueryClient();
	const loginClient = useLoginClient();
	const warmTab = useCallback(async (tab: string, preload = false) => {
		if (!serverId || !Number.isSafeInteger(serverId) || serverId < 1) return;
		if (tab === "Connectivity" && connectivity) {
			void loadServerConnectivity().catch(() => {});
			await client.prefetchQuery(connectivityQueryOptions(serverId, preload));
		} else if ((tab === "BGP" && bgp) || (tab === "Streaming" && streaming)) {
			void loadServerNetworkInsight().catch(() => {});
			if (tab === "BGP") void loadBGPTopology().catch(() => {});
			// Resolve identity before choosing a cache key: an administrator's
			// IP-bearing response must never be cached as a guest response.
			const member = await loginClient.fetchQuery(loginUserQueryOptions()).catch(() => undefined);
			if (member === undefined) return; // Unknown identity must not populate the guest cache.
			const viewer = member?.data?.id || 0;
			await client.prefetchQuery(insightQueryOptions(serverId, tab === "BGP" ? "bgp" : "streaming", viewer, preload));
		}
	}, [client, loginClient, serverId, connectivity, bgp, streaming]);

	useEffect(() => {
		if (!serverId || !Number.isSafeInteger(serverId) || serverId < 1) return;
		let stopped = false;
		let cancelIdle: (() => void) | undefined;
		const primary = [
			loadServerDetailChart(), loadServerNetworkSection(), loadNetworkChart(),
			client.prefetchQuery(monitorQueryOptions(serverId, "1d")),
		];
		void Promise.allSettled(primary).then(() => {
			const tabs = ["Connectivity", "Streaming", "BGP"];
			const next = () => {
				if (stopped || !tabs.length) return;
				cancelIdle = whenIdle(() => {
					if (stopped) return;
					void warmTab(tabs.shift()!, true).then(next, next);
				});
			};
			next();
		});
		return () => { stopped = true; cancelIdle?.(); };
	}, [client, serverId, warmTab]);
 // A prefetched query may never gain a chart subscriber when the visitor goes
 // back early. Abort only this node's unused read, preserving its cached data.
 useEffect(() => () => {
  if (serverId) void client.cancelQueries({ queryKey: ["monitor", serverId, "1d"], exact: true, type: "inactive" });
 }, [client, serverId]);
 return warmTab;
}
