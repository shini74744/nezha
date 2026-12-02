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
	low: "[--cpu-band-color:var(--color-emerald-500)] dark:[--cpu-band-color:var(--color-emerald-400)]",
	medium: "[--cpu-band-color:var(--color-amber-500)] dark:[--cpu-band-color:var(--color-amber-400)]",
	high: "[--cpu-band-color:var(--color-rose-500)] dark:[--cpu-band-color:var(--color-rose-400)]",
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
					className={cn("group flex min-w-0 cursor-pointer items-end justify-center pb-0.5 pt-4 font-normal text-foreground focus-visible:outline-none", colors[band])}>
					<span aria-hidden="true" className={cn("pointer-events-none absolute top-0 z-10 flex h-5 items-start pt-1.5", selected !== "distribution" && selected !== band && "opacity-50")}
						style={{ left: `${total ? 100 * starts[band] / total : 0}%`, width: `${total ? 100 * counts[band] / total : 0}%` }}>
						<span className={cn("pointer-events-auto h-1.5 w-full bg-(--cpu-band-color)", starts[band] === 0 && "rounded-l-full", starts[band] + counts[band] === total && "rounded-r-full")} />
					</span>
					<span className={cn("flex h-full w-full items-end justify-center gap-0.5 overflow-hidden rounded-b-xl border-b-2 border-transparent px-1 pb-px group-focus-visible:outline-2 group-focus-visible:outline-blue-500",
						selected === band ? "border-b-(--cpu-band-color) bg-current/5" : "group-hover:bg-current/5")}>
						<span className="truncate">{t(`serverOverview.cpuBands.${band}`)}</span>
						<span className="shrink-0">{counts[band]}</span>
					</span>
				</button>
			))}
		</div>
	);
}
