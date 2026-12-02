import { useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { formatBytes } from "@/lib/format";
import { monitorQueryOptions } from "@/lib/monitor-query";
import type { NezhaServer } from "@/types/nezha-api";

const grid = "grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border bg-card/70 p-4 text-sm sm:grid-cols-4";

export function MetricDataPreview({ server }: { server: NezhaServer }) {
	const { t } = useTranslation();
	const { cpu, mem_used, disk_used, tcp_conn_count } = server.state;
	return <dl className={grid} data-detail-metric-preview>
		{[
			["CPU", Number.isFinite(cpu) ? `${cpu.toFixed(1)}%` : "—"],
			[t("serverDetailChart.mem"), formatBytes(mem_used)],
			[t("serverDetailChart.disk"), formatBytes(disk_used)],
			["TCP", Number.isFinite(tcp_conn_count) ? String(tcp_conn_count) : "—"],
		].map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>)}
	</dl>;
}

export function NetworkDataPreview({ serverId }: { serverId: number }) {
	const { t } = useTranslation();
	const client = useQueryClient();
	const query = monitorQueryOptions(serverId, "1d");
	// The detail route owns this request. Read the same cache while the plotting code loads.
	const state = useSyncExternalStore(client.getQueryCache().subscribe, () => client.getQueryState(query.queryKey));
	if (!state?.data) {
		if (state?.status === "error") return <div role="alert" className="rounded-xl border p-4 text-sm">
			{t("monitor.loadError")} <button className="underline" onClick={() => void client.prefetchQuery(query)}>{t("statistics.retry")}</button>
		</div>;
		return <div role="status" className="rounded-xl border bg-card/70 p-4 text-sm text-muted-foreground">{t("serviceTracker.loading")}</div>;
	}
	const rows = state.data.data.filter(row => row.created_at?.length && row.avg_delay?.length);
	if (!rows.length) return <div role="status" className="rounded-xl border p-4 text-sm">{t("monitor.noData")}</div>;
	return <dl className={grid} data-detail-network-preview>
		{rows.map(row => {
			const index = Math.min(row.created_at.length, row.avg_delay.length) - 1;
			const delay = row.avg_delay[index];
			return <div key={row.monitor_id}><dt className="break-words text-muted-foreground">{row.monitor_name}</dt>
				<dd className="font-medium tabular-nums">{Number.isFinite(delay) ? `${delay.toFixed(2)} ms` : "—"}</dd></div>;
		})}
	</dl>;
}
