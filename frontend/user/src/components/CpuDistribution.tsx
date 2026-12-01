import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const bands = ["low", "medium", "high"] as const;
export type CpuBand = (typeof bands)[number];
export type CpuView = "average" | "distribution" | CpuBand;
export type CpuBandCounts = Record<CpuBand, number>;

export function cpuBandFor(usage = 0): CpuBand {
	if (usage < 50) return "low";
	if (usage < 80) return "medium";
	return "high";
}

const colors = {
	low: "bg-emerald-500 dark:bg-emerald-400",
	medium: "bg-amber-500 dark:bg-amber-400",
	high: "bg-rose-500 dark:bg-rose-400",
};
const ranges = { low: "< 50%", medium: "50% – < 80%", high: "≥ 80%" };

export function CpuDistribution({ counts, selected, onSelect }: {
	counts: CpuBandCounts;
	selected: CpuView;
	onSelect: (view: CpuView) => void;
}) {
	const { t } = useTranslation();
	const total = counts.low + counts.medium + counts.high;
	const starts = { low: 0, medium: counts.low, high: counts.low + counts.medium };
	return (
		<div className="relative isolate grid h-full grid-cols-3 items-stretch text-[11px] leading-4 tabular-nums sm:text-xs">
			<span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1.5 h-1.5 rounded-full bg-current/10" />
			{bands.map(band => (
				<button key={band} type="button" data-cpu-band={band} aria-pressed={selected === band}
					aria-description={`CPU ${ranges[band]}`}
					onClick={() => onSelect(selected === band ? "distribution" : band)}
					disabled={!counts[band] && selected !== band}
					className="flex min-w-0 cursor-pointer items-end justify-center gap-0.5 rounded-sm pb-0.5 pt-4 font-normal text-foreground hover:bg-current/5 focus-visible:outline-2 focus-visible:-outline-offset-2 aria-pressed:bg-current/10 aria-pressed:shadow-[inset_0_-2px_0_currentColor] disabled:cursor-default disabled:text-muted-foreground">
					<span aria-hidden="true" className={cn("absolute top-0 z-10 flex h-5 items-start pt-1.5", selected !== "distribution" && selected !== band && "opacity-50")}
						style={{ left: `${total ? 100 * starts[band] / total : 0}%`, width: `${total ? 100 * counts[band] / total : 0}%` }}>
						<span className={cn("h-1.5 w-full", colors[band], starts[band] === 0 && "rounded-l-full", starts[band] + counts[band] === total && "rounded-r-full")} />
					</span>
					<span className="truncate">{t(`serverOverview.cpuBands.${band}`)}</span>
					<span className="shrink-0">{counts[band]}</span>
				</button>
			))}
		</div>
	);
}
