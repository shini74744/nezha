import {useHomeCardLive} from "@/context/home-list-active";
import { Server } from "lucide-react";
import { GitHubIcon } from "@/components/Icon";
import {
	useEffect,
	useState,
	type ReactNode,
	type CSSProperties,
} from "react";
import { useFeature } from "./context";
import {FitFooterRow} from "./fit-footer-row";
import { formatBytes } from "@/lib/format";
import {greetingMessages, chooseGreeting} from "./greeting-clock";
import "./rate.css";
import { speedColor } from "./speed-color";
import { RateTrace } from "./RateTrace";
import { speedEffect } from "./speed-effect";
import { useRateIconAlignment } from "./use-rate-icon-alignment";
type TickListener = (now: number) => void;
type Clock = { listeners: Set<TickListener>; timer: ReturnType<typeof setInterval> };
const clocks = new Map<number, Clock>();

function subscribeTick(period: number, listener: TickListener) {
	let clock = clocks.get(period);
	if (!clock) {
		const listeners = new Set<TickListener>();
		const timer = setInterval(() => {
			const now = Date.now();
			for (const notify of listeners) notify(now);
		}, period);
		clock = { listeners, timer };
		clocks.set(period, clock);
	}
	const { listeners, timer } = clock;
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) {
			clearInterval(timer);
			clocks.delete(period);
		}
	};
}

export function useTick(period = 1000) {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (period > 0) return subscribeTick(period, setNow);
	}, [period]);
	return now;
}
export function NativeDescription({ fallback }: { fallback: ReactNode }) {
	const runtime = useFeature("runtime"),
		brand = useFeature("branding"),
		now = useTick(runtime.enabled ? 1000 : 0);
	if (runtime.enabled) {
		const delta = Math.max(
			0,
			Math.floor((now - Date.parse(runtime.startDate)) / 1000),
		);
		return (
			<>
				{runtime.prefix}
				{Math.floor(delta / 86400)}天{Math.floor(delta / 3600) % 24}小时
				{Math.floor(delta / 60) % 60}分{delta % 60}秒
			</>
		);
	}
	return <>{brand.enabled ? brand.description : fallback}</>;
}
export function NativeGreeting({ fallback }: { fallback: ReactNode }) {
	const f = useFeature("greeting");
	const now = useTick(f.enabled ? 1000 : 0);
	// Depend on the active texts, not each tick; do not reroll every second.
	const messagesKey = JSON.stringify(greetingMessages(f.rules, new Date(now)));
	const [selection, setSelection] = useState({ key: "", text: "" });
	useEffect(() => {
		if (!f.enabled) return;
		let last = "";
		try { last = localStorage.getItem("lastGreeting") || ""; } catch {}
		const next = chooseGreeting(JSON.parse(messagesKey), last);
		setSelection({ key: messagesKey, text: next });
		if (next) {
			try { localStorage.setItem("lastGreeting", next); } catch {}
		}
	}, [messagesKey, f.enabled]);
	return <>{f.enabled && selection.key === messagesKey && selection.text ? selection.text : fallback}</>;
}
const namePhase = [Math.random(), Math.random()];
export function NativeName({
	children,
	online,
	detail = false,
}: {
	children: ReactNode;
	online: boolean;
	detail?: boolean;
}) {
	const active = useHomeCardLive();
	const f = useFeature("nameColor"),
		enabled = f.enabled && (detail ? f.detail : f.list),
		now = useTick(active && enabled && online ? 1000 : 0);
	const [offlineAlpha, setOfflineAlpha] = useState("0.60");
	useEffect(() => {
		setOfflineAlpha("0.60");
		if (!active || !enabled || online) return;
		let phase = 0, direction = 1;
		const timer = window.setInterval(() => {
			phase += direction * 0.05;
			if (phase >= 1) { phase = 1; direction = -1; }
			else if (phase <= 0) { phase = 0; direction = 1; }
			setOfflineAlpha((0.4 + phase * 0.4).toFixed(2));
		}, 100);
		return () => window.clearInterval(timer);
	}, [active, enabled, online]);
	const hue =
		30 + (((now % 300000) / 300000 + namePhase[detail ? 1 : 0]) % 1) * 300;
	return (
		<span
			className={
				enabled ? (online ? "nz-name-online" : "nz-name-offline") : undefined
			}
			style={
				enabled
					? {
						color: online ? "hsl(" + hue.toFixed(0) + ",80%,60%)" : "rgba(255, 0, 0, " + offlineAlpha + ")",
						"--nz-name-light-color": online ? "hsl(" + hue.toFixed(0) + ",72%,28%)" : "rgba(153,27,27," + (0.75 + Number(offlineAlpha) * 0.25).toFixed(3) + ")",
					} as CSSProperties
					: undefined
			}
		>
			{children}
		</span>
	);
}
// Keep the existing phase when the tier changes. The CSS blink lasts 2 seconds.
const blinkRates = [0, 0, 1.1, 1.4, 1.8, 2000 / 700];

function syncBlinkRate(element: HTMLElement, level: number) {
	const blink = element.getAnimations?.().find(a => (a as CSSAnimation).animationName === "nz-rate-blink");
	if (blink && blinkRates[level]) blink.updatePlaybackRate?.(blinkRates[level]);
}

function OverviewRateValue({value, level, icon}: {value: ReactNode; level: number; icon?: ReactNode}) {
	const label = useRateIconAlignment(value);
	useEffect(() => {
		if (label.current && level >= 2) syncBlinkRate(label.current, level);
	}, [level]);
	return <>{icon && <span aria-hidden="true" className="nz-rate-icon-slot">{icon}</span>}<span ref={label} className="nz-rate-value" data-blink-tier={level}
		onAnimationStart={event => {
			if (event.animationName === "nz-rate-blink") syncBlinkRate(event.currentTarget, level);
		}}>{value}<span className="nz-rate-baseline" aria-hidden="true" /></span></>;
}

export function formatSpeed(bytes: number, bits: boolean, overview = false) {
	const n = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
	if (!bits) return formatBytes(n) + "/s";
	const mbps = (n * 8) / 1048576,
		threshold = overview ? 1024 : 1000;
	if (mbps <= 0) return "0Mbps";
	return mbps >= threshold
		? (mbps / threshold).toFixed(2) + "Gbps"
		: mbps >= 100
			? mbps.toFixed(0) + "Mbps"
			: mbps >= 10
				? mbps.toFixed(1) + "Mbps"
				: mbps.toFixed(2) + "Mbps";
}
export function NativeSpeed({
	bytes,
	direction,
	fallback,
	icon,
	overview = false,
}: {
	bytes: number;
	direction: "up" | "down";
	fallback?: ReactNode;
	icon?: ReactNode;
	overview?: boolean;
}) {
	const shared = useFeature("speed");
 if (Number.isNaN(bytes)) return <span>—</span>;
 const f = overview ? {enabled:shared.enabled && shared.overviewEnabled,bits:shared.overviewBits,color:shared.overviewColor,animation:shared.overviewAnimation}
  : {...shared,enabled:shared.enabled && shared.cardEnabled};
	if (!f.enabled || (!f.bits && !f.color && !f.animation)) {
		const value = fallback ?? formatSpeed(bytes, false);
		const paper = import.meta.env.VITE_THEME_VARIANT === "paper";
		if (overview) return <span data-native-speed={paper ? direction : undefined} className="nz-network-speed"><OverviewRateValue icon={icon} value={value} level={0} /></span>;
		return paper ? <span data-native-speed={direction}>{icon}<span className="nz-rate-value">{value}</span></span> : <>{icon}{value}</>;
	}
	const color = speedColor(bytes, direction, overview);
	const {level, className: effect} = speedEffect(bytes, direction, overview);
	const value = formatSpeed(bytes, f.bits, overview);
	return (
		<><span
			data-native-speed={direction}
			data-rate-unit={overview ? (f.bits ? "bits" : "bytes") : undefined}
			data-wash-tier={overview && f.color && level >= 2 ? level : undefined}
			data-wash-motion={overview && f.animation ? "" : undefined}
			data-color={f.color}
			className={[
        overview ? "nz-network-speed nz-overview-rate" : "",
        f.animation && level > 0 ? (overview ? "" : "nz-speed nz-card-rate ") + effect : "",
      ].filter(Boolean).join(" ") || undefined}
			style={f.color ? { color } : undefined}
		>
			{overview ? <OverviewRateValue icon={icon} value={value} level={f.animation ? level : 0} /> : <>{icon}<span>{value}</span></>}
		</span>
		{overview && f.animation &&
			<RateTrace level={level} direction={direction} color={f.color} />}
		</>
	);
}

export { NativeTraffic } from "./traffic";
function FooterGradientText({ text }: { text: string }) {
	return (
		<span className="nz-footer-brand-text">
			<span className="nz-footer-aurora">{text}</span>
			<span className="nz-footer-sweep" aria-hidden="true">{text}</span>
		</span>
	);
}
export function NativeFooter() {
	const f = useFeature("footer");

	return (
		<footer className="mx-auto w-full max-w-5xl px-4 pb-4 text-sm">
			<FitFooterRow>
			<a
				href={f.url}
				target="_blank"
				rel="noopener noreferrer"
				className="nz-brand-footer"
			>
				<Server aria-hidden="true" className="nz-footer-icon" />
				<FooterGradientText text={f.text} />
			</a>
			<a
				href={f.poweredUrl}
				target="_blank"
				rel="noopener noreferrer"
				className="nz-powered"
			>
				<GitHubIcon aria-hidden="true" fill="currentColor" className="nz-footer-icon" /> <FooterGradientText text={f.poweredText} />
			</a>
			</FitFooterRow>
		</footer>
	);
}
export {NativeFooterIP} from "./footer-ip";
