import { CpuChipIcon, CircleStackIcon, ShareIcon } from "@heroicons/react/24/outline";
import { ArrowLeftRight, Server } from "lucide-react";
import { type CSSProperties, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ResourceCardKey } from "@appearance/shared/resource-cards";
import { CpuDistribution, type CpuBandCounts, type CpuView } from "@/components/CpuDistribution";
import { ConnectionChanges } from "@/components/ConnectionChanges";
import { Card } from "@/components/ui/card";
import { DiskIORates } from "@/components/DiskCardHeader";
import { formatBytes } from "@/lib/format";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import "./connection-total.css";

export type ResourceTotals = {
	tcp: number;
	udp: number;
	reporters: number[];
	cpuSum: number;
	cpuBands: CpuBandCounts;
	samples: number;
	memUsed: number;
	memTotal: number;
	diskUsed: number;
	diskTotal: number;
	swapUsed: number;
	swapTotal: number;
	swapHosts: number;
	writeSpeed: number;
	readSpeed: number;
	ioHosts: number;
};

export default function ResourceOverview({ totals, online, visible, cpuView, onCpuViewChange, group, time, connected }: {
	totals: ResourceTotals;
	online: number;
	visible: ResourceCardKey[];
	cpuView: CpuView;
	onCpuViewChange: (view: CpuView) => void;
	group: string;
	time: number;
	connected: boolean;
}) {
	const { t, i18n } = useTranslation();
	const [showSwap, setShowSwap] = useState(false);
	const [showDiskIO, setShowDiskIO] = useState(false);
	const mobile = useMediaQuery("(max-width: 767px), (pointer: coarse)");
	const connectionCount = useMemo(
		() => new Intl.NumberFormat(i18n.language, { useGrouping: !mobile, maximumFractionDigits: 0 }).format,
		[i18n.language, mobile],
	);
	if (!visible.length) return null;
	const { tcp, udp, samples, cpuSum } = totals;
	const count = (value: number) => value.toLocaleString(i18n.language);
	const capacity = (used: number, total: number) => {
		if (!total) return { value: "—", unit: "", detail: "—" };
		const [value, unit] = formatBytes(used, 1).split(" ");
		return {
			value, unit,
			detail: t("serverOverview.capacitySummary", {
				total: formatBytes(total, 1),
				percent: ((used / total) * 100).toFixed(1),
			}),
		};
	};
	const swap = totals.swapHosts && !totals.swapTotal
		? { value: "0", unit: "B", detail: t("serverOverview.noSwap") }
		: capacity(totals.swapUsed, totals.swapTotal);
	const diskRate = (speed: number) => {
		if (!totals.ioHosts) return "—";
		return speed < 1024 ? count(speed) + " B/s" : formatBytes(speed, 1) + "/s";
	};
	const cards = {
		connections: {
			icon: ShareIcon,
			accent: "text-emerald-700 dark:text-emerald-400",
			value: samples ? connectionCount(tcp + udp) : "—", unit: samples ? "Conn" : "",
			detail: <>
				<span className="min-w-0">TCP <span data-protocol-count="tcp">{samples ? connectionCount(tcp) : "—"}</span></span>
				<span className="@max-[195px]:hidden"> · </span>
				<span className="min-w-0">UDP <span data-protocol-count="udp">{samples ? connectionCount(udp) : "—"}</span></span>
			</>,
		},
		averageCpu: {
			icon: CpuChipIcon,
			accent: "text-amber-700 dark:text-amber-400",
			value: samples ? (cpuSum / samples).toFixed(1) : "—", unit: samples ? "%" : "",
			detail: t("serverOverview.onlineNodeCount", { count: online }),
		},
		memoryUsage: {
			icon: Server,
			accent: "text-indigo-700 dark:text-indigo-400",
			...(showSwap ? swap : capacity(totals.memUsed, totals.memTotal)),
		},
		diskUsage: {
			icon: CircleStackIcon,
			accent: "text-orange-700 dark:text-orange-400",
			...capacity(totals.diskUsed, totals.diskTotal),
		},
	};

	const modes = {
		averageCpu: { alt: "cpuDistribution", active: cpuView !== "average", toggle: () => onCpuViewChange(cpuView === "average" ? "distribution" : "average") },
		memoryUsage: { alt: "swapUsage", active: showSwap, toggle: () => setShowSwap(v => !v) },
		diskUsage: { alt: "diskIO", active: showDiskIO, toggle: () => setShowDiskIO(v => !v) },
	};
	return (
		<dl className={cn("mt-4 grid gap-4", visible.length === 1 ? "grid-cols-1" : "grid-cols-2",
			visible.length === 3 && "lg:grid-cols-3", visible.length === 4 && "lg:grid-cols-4")} data-resource-overview>
			{visible.map(key => {
				const { icon: Icon, accent, value, unit, detail } = cards[key];
				const mode = key === "connections" ? undefined : modes[key];
				const cpuBandsVisible = key === "averageCpu" && cpuView !== "average";
				const diskRatesVisible = key === "diskUsage" && showDiskIO;
				const alternate = cpuBandsVisible || diskRatesVisible;
				const label = t(`serverOverview.${mode?.active ? mode.alt : key}`);
				const next = mode && t(`serverOverview.${mode.active ? key : mode.alt}`);
				const reporting = diskRatesVisible ? t("serverOverview.reportingNodes", { count: totals.ioHosts, online }) : "";
				return (
					<Card key={key} className={cn("relative grid min-w-0 grid-cols-1 content-center px-3 py-2 max-[359px]:px-2 sm:px-5 sm:py-3", key === "connections" && "@container grid-cols-[minmax(0,1fr)_min(45%,5.25rem)]", window.CustomBackgroundImage && "bg-card/70")}>
						<dt className={cn("col-start-1 row-start-1 flex min-w-0 items-center gap-1.5 text-sm leading-5 font-medium", key === "connections" && "@max-[195px]:gap-1 @max-[165px]:gap-0.5 @max-[165px]:text-xs")}>
							<span className={cn("flex size-5 shrink-0 items-center justify-center rounded-md bg-current/8 ring-1 ring-current/20", accent, key === "connections" && "@max-[165px]:size-4")}>
								<Icon aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
						</span>
							{mode ? <button type="button" onClick={mode.toggle}
								aria-description={t("serverOverview.switchTo", { metric: next })}
								className="inline-flex min-w-0 cursor-pointer touch-manipulation items-center gap-1 rounded-sm text-left after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2">
								<span className="truncate">{label}</span><ArrowLeftRight aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
							</button> : <span className="truncate">{label}</span>}
							{diskRatesVisible && <span className="ml-auto shrink-0 text-[10px] text-muted-foreground tabular-nums max-[479px]:sr-only">
								<span aria-hidden="true">{totals.ioHosts}/{online}</span>
								<span className="sr-only">{reporting}</span>
							</span>}
					</dt>
						<dd aria-hidden={alternate || undefined}
							className={cn("col-start-1 row-start-2 mt-1 flex flex-wrap items-baseline gap-x-1 tabular-nums", key === "connections" && "connection-total", alternate && "invisible")}
							style={key === "connections" ? { "--count-length": value.length } as CSSProperties : undefined}>
							<span className={cn("text-lg font-semibold leading-5", key === "connections" && "min-w-0 [overflow-wrap:anywhere]")}>
								{value}
							</span>
							{unit && <span className="text-xs font-medium text-muted-foreground">{unit}</span>}
						</dd>
						<dd aria-hidden={alternate || undefined} className={cn("col-start-1 row-start-3 mt-0.5 text-[11px] leading-4 text-muted-foreground tabular-nums sm:text-xs", alternate && "invisible", key === "connections" && "col-span-full @max-[195px]:grid @max-[195px]:grid-cols-2 @max-[195px]:gap-x-1 @max-[195px]:[overflow-wrap:anywhere] @max-[145px]:text-[10px]")}>
							{detail}
						</dd>
						{key === "connections" && <ConnectionChanges key={JSON.stringify([group, totals.reporters])}
							time={time} connected={connected && samples > 0} tcp={tcp} udp={udp} formatCount={connectionCount} />}
						{cpuBandsVisible && <dd className="relative z-10 col-start-1 row-start-2 row-end-4 mt-1 min-w-0">
							<div className="absolute inset-0"><CpuDistribution counts={totals.cpuBands} selected={cpuView} onSelect={onCpuViewChange} /></div>
						</dd>}
						{/* Share the capacity rows so wrapped totals on small screens keep their space. */}
						{diskRatesVisible && <dd className="col-start-1 row-start-2 row-end-4 mt-1 self-center">
							<DiskIORates read={diskRate(totals.readSpeed)} write={diskRate(totals.writeSpeed)}
								readLabel={t("serverOverview.diskRead")} writeLabel={t("serverOverview.diskWrite")}
								className="min-h-[38px] grid-cols-[minmax(0,1fr)_auto] text-xs leading-4 [&_[data-disk-rate-label]]:truncate [&_[data-disk-rate-value]]:font-semibold" />
						</dd>}
				</Card>
			)})}
		</dl>
	);
}
