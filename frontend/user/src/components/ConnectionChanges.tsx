import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Counts = { tcp: number; udp: number };
type Sample = Counts & { time: number };

export function ConnectionChanges({ time, connected, tcp, udp, hasSamples, formatCount }: Sample & {
	connected: boolean;
	hasSamples: boolean;
	formatCount: (value: number) => string;
}) {
	const previous = useRef<Sample | null>(null);
	const seenTime = useRef<number | null>(null);
	const [change, setChange] = useState<Counts | null>(null);
	useLayoutEffect(() => {
		if (!connected) {
			seenTime.current = time;
			previous.current = null;
			setChange(null);
			return;
		}
		if (time === seenTime.current) return;
		const last = previous.current;
		seenTime.current = time;
		previous.current = { time, tcp, udp };
		setChange(last && time > last.time ? { tcp: tcp - last.tcp, udp: udp - last.udp } : null);
	}, [connected, time, tcp, udp]);

	return (
		<dd data-connection-changes className="col-start-2 row-start-1 row-end-3 ml-1 grid grid-cols-[2.25em_1ch_minmax(5.8ch,max-content)] items-baseline gap-x-0.5 self-center text-[11px] leading-4 tabular-nums @max-[195px]:col-span-full @max-[195px]:col-start-1 @max-[195px]:row-start-3 @max-[195px]:row-end-auto @max-[195px]:mt-0.5 @max-[195px]:ml-0 @max-[195px]:grid-cols-[2.25em_minmax(0,1fr)_1ch_minmax(0,1fr)] @max-[195px]:leading-3 @max-[165px]:text-[10px]">
			{(["tcp", "udp"] as const).map(protocol => {
				const delta = change?.[protocol];
				const amount = delta === undefined ? null : Math.abs(delta);
				const tone = delta ? delta > 0 ? "text-orange-700 dark:text-orange-300" : "text-teal-700 dark:text-teal-300" : "text-muted-foreground";
				const sign = delta ? delta > 0 ? "+" : "-" : "";
				const value = amount === null ? "—" : formatCount(amount);
				return (
					<Fragment key={protocol}>
						<span className="text-left font-medium text-muted-foreground">
							<span className="sr-only">{protocol.toUpperCase()}</span>
							<span aria-hidden="true" className="grid grid-cols-3">
								{[...protocol.toUpperCase()].map(letter => <span key={letter}>{letter}</span>)}
							</span>
						</span>
						<span data-protocol-count={protocol} className="hidden min-w-0 text-right [overflow-wrap:anywhere] @max-[195px]:block">
							{hasSamples ? formatCount(protocol === "tcp" ? tcp : udp) : "—"}
						</span>
						<span data-delta-sign={protocol} className={cn("text-center font-semibold", tone)}>{sign}</span>
						<span data-delta-value={protocol} className={cn("min-w-0 text-right font-semibold [overflow-wrap:anywhere]", tone)}>
							<span aria-hidden="true">{value}</span><span className="sr-only">{amount ?? "—"}</span>
						</span>
					</Fragment>
				);
			})}
		</dd>
	);
}
