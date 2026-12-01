import { CpuChipIcon, CircleStackIcon, ServerStackIcon, ShareIcon } from "@heroicons/react/24/outline";
import { ArrowLeftRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { visibleResourceCards } from "@appearance/shared/resource-cards";
import { useAppearance } from "@appearance/site/context";
import { useDoraResourceCards } from "@appearance/themes/doraemon/Appearance";
import { Card } from "@/components/ui/card";
import { DiskIORates } from "@/components/DiskCardHeader";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ResourceTotals = {
	tcp: number;
	udp: number;
	cpuSum: number;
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

export default function ResourceOverview({ totals, online }: { totals: ResourceTotals; online: number }) {
	const { t, i18n } = useTranslation();
	const [showSwap, setShowSwap] = useState(false);
	const [showDiskIO, setShowDiskIO] = useState(false);
	const standard = useAppearance().features.resourceCards;
	const dora = useDoraResourceCards();
	const visible = visibleResourceCards(import.meta.env.VITE_THEME_VARIANT === "doraemon" ? dora : standard);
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
			value: samples ? count(tcp + udp) : "—", unit: samples ? "Conn" : "",
			detail: samples ? `TCP ${count(tcp)} · UDP ${count(udp)}` : "TCP — · UDP —",
		},
		averageCpu: {
			icon: CpuChipIcon,
			accent: "text-amber-700 dark:text-amber-400",
			value: samples ? (cpuSum / samples).toFixed(1) : "—", unit: samples ? "%" : "",
			detail: t("serverOverview.onlineNodeCount", { count: online }),
		},
		memoryUsage: {
			icon: ServerStackIcon,
			accent: "text-indigo-700 dark:text-indigo-400",
			...(showSwap ? swap : capacity(totals.memUsed, totals.memTotal)),
		},
		diskUsage: {
			icon: CircleStackIcon,
			accent: "text-orange-700 dark:text-orange-400",
			...capacity(totals.diskUsed, totals.diskTotal),
		},
	};

	return (
		<dl className={cn("mt-4 grid gap-4", visible.length === 1 ? "grid-cols-1" : "grid-cols-2",
			visible.length === 3 && "lg:grid-cols-3", visible.length === 4 && "lg:grid-cols-4")} data-resource-overview>
			{visible.map(key => {
				const { icon: Icon, accent, value, unit, detail } = cards[key];
				const toggle = key === "memoryUsage" ? () => setShowSwap(v => !v)
					: key === "diskUsage" ? () => setShowDiskIO(v => !v) : undefined;
				const alt = key === "memoryUsage" ? "swapUsage" : "diskIO";
				const diskRatesVisible = key === "diskUsage" && showDiskIO;
				const active = key === "memoryUsage" ? showSwap : diskRatesVisible;
				const label = t(`serverOverview.${active ? alt : key}`);
				const next = t(`serverOverview.${active ? key : alt}`);
				const reporting = diskRatesVisible ? t("serverOverview.reportingNodes", { count: totals.ioHosts, online }) : "";
				return (
					<Card key={key} className={cn("relative grid min-w-0 grid-cols-1 content-center px-3 py-2 max-[359px]:px-2 sm:px-5 sm:py-3", window.CustomBackgroundImage && "bg-card/70")}>
						<dt className="col-start-1 row-start-1 flex items-center gap-1.5 text-sm leading-5 font-medium">
							<span className={cn("flex size-5 shrink-0 items-center justify-center rounded-md bg-current/8 ring-1 ring-current/20", accent)}>
								<Icon aria-hidden="true" className="size-3.5" />
						</span>
							{toggle ? <button type="button" onClick={toggle}
								title={[t("serverOverview.switchTo", { metric: next }), reporting].filter(Boolean).join(" · ")}
								className="inline-flex min-w-0 cursor-pointer touch-manipulation items-center gap-1 rounded-sm text-left after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2">
								<span className="truncate">{label}</span><ArrowLeftRight aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
							</button> : label}
							{diskRatesVisible && <span className="ml-auto shrink-0 text-[10px] text-muted-foreground tabular-nums max-[479px]:sr-only"
								title={reporting}>
								<span aria-hidden="true">{totals.ioHosts}/{online}</span>
								<span className="sr-only">{reporting}</span>
							</span>}
					</dt>
						<dd aria-hidden={diskRatesVisible || undefined} className={cn("col-start-1 row-start-2 mt-1 flex flex-wrap items-baseline gap-x-1 tabular-nums", diskRatesVisible && "invisible")}>
							<span className="text-lg font-semibold leading-5">{value}</span>
							{unit && <span className="text-xs font-medium text-muted-foreground">{unit}</span>}
						</dd>
						<dd aria-hidden={diskRatesVisible || undefined} className={cn("col-start-1 row-start-3 mt-0.5 text-[11px] leading-4 text-muted-foreground tabular-nums sm:text-xs", diskRatesVisible && "invisible")}>{detail}</dd>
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
