import { PaperIllustration } from "@appearance/themes/paper/PaperChapter";
import { useLoginUser, useLoginClient } from "@/hooks/use-login-user";
import { useQueryClient } from "@tanstack/react-query";
import { EditorButton, RateEditor } from "./RateEditor";
import { useNetworkTypeMotion } from "./use-network-type-motion";
import { useRateEditor } from "./rate-editor-model";
import { useRef, type ReactNode } from "react";
import {createFiveTapGate} from "@/lib/five-tap";
import {useFeature} from "@appearance/site/context";
import {NativeSpeed} from "@appearance/site/widgets";
import {
	ArrowDownCircleIcon,
	ArrowUpCircleIcon,
} from "@heroicons/react/20/solid";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/ui/card";
import { useStatus } from "@/hooks/use-status";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import NumericText from "./NumericText";

type ServerOverviewProps = {
	atlasEntry?: ReactNode;
	onToggleDisplayHidden?: () => void;
	displayHiddenExpanded?: boolean;
	online: number;
	offline: number;
	total: number;
	up: number;
	down: number;
	upSpeed: number;
	downSpeed: number;
};

export default function ServerOverview({
	atlasEntry,
	onToggleDisplayHidden,
	displayHiddenExpanded = false,
	online,
	offline,
	total,
	up,
	down,
	upSpeed,
	downSpeed,
}: ServerOverviewProps) {
	const { t } = useTranslation();
	const { status, setStatus } = useStatus();
	const customBackgroundImage =
		(window.CustomBackgroundImage as string) !== ""
			? window.CustomBackgroundImage
			: undefined;

	return (
		<section className="grid grid-cols-2 gap-4 lg:grid-cols-4 server-overview">
			<Card
				onClick={() => {
					setStatus("all");
				}}
				className={cn(
					"relative group cursor-pointer transition-all hover:ring-blue-500 dark:hover:ring-blue-600",
					{
						"bg-card/70": customBackgroundImage,
					},
				)}
			>
				<CardContent className="flex h-full items-center px-6 py-3" style={{ paddingInlineEnd: 43 }}>
					<section className="flex flex-col gap-1">
						<p className="text-sm font-medium md:text-base">
							{t("serverOverview.totalServers")}
						</p>
						<div className="flex items-center gap-2">
							<span className="relative flex h-2 w-2">
								<span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500"></span>
							</span>
							<NumericText value={total} className="text-lg font-semibold" />
						</div>
					</section>
				</CardContent>
				{atlasEntry}
			</Card>
			<Card
				onClick={() => {
					setStatus("online");
				}}
				className={cn(
					"cursor-pointer ring-1 transition-all hover:ring-green-500 dark:hover:ring-green-600",
					{
						"bg-card/70": customBackgroundImage,
					},
					{
						"border-transparent ring-2 ring-green-500 dark:ring-green-600":
							status === "online",
					},
				)}
			>
				<CardContent className="flex h-full items-center px-6 py-3">
					<section className="flex flex-col gap-1">
						<p className="text-sm font-medium md:text-base">
							{t("serverOverview.onlineServers")}
						</p>
						<div className="flex items-center gap-2">
							<span className="relative flex h-2 w-2">
								<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75"></span>
								<span className="relative inline-flex h-2 w-2 rounded-full bg-green-500"></span>
							</span>
							<NumericText value={online} className="text-lg font-semibold" />
						</div>
					</section>
				</CardContent>
			</Card>
			<Card
				onClick={() => {
					setStatus("offline");
				}}
				className={cn(
					"cursor-pointer ring-1 transition-all hover:ring-red-500 dark:hover:ring-red-600",
					{
						"bg-card/70": customBackgroundImage,
					},
					{
						"border-transparent ring-2 ring-red-500 dark:ring-red-600":
							status === "offline",
					},
				)}
			>
				<CardContent className="flex h-full items-center px-6 py-3">
					<section className="flex flex-col gap-1">
						<p className="text-sm font-medium md:text-base">
							{t("serverOverview.offlineServers")}
						</p>
						<div className="flex items-center gap-2">
							<span className="relative flex h-2 w-2">
								<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75"></span>
								<span className="relative inline-flex h-2 w-2 rounded-full bg-red-500"></span>
							</span>
							<NumericText value={offline} className="text-lg font-semibold" />
						</div>
					</section>
				</CardContent>
			</Card>
			<NetworkOverview
				up={up} down={down} upSpeed={upSpeed} downSpeed={downSpeed}
				displayHiddenExpanded={displayHiddenExpanded} onToggleDisplayHidden={onToggleDisplayHidden}
			/>
		</section>
	);
}


type NetworkProps = Pick<
	ServerOverviewProps,
	"up" | "down" | "upSpeed" | "downSpeed" | "onToggleDisplayHidden" | "displayHiddenExpanded"
>;

function NetworkOverview(props: NetworkProps) {
	const speed = useFeature("speed");
	return speed.enabled && speed.overviewEnabled && speed.overviewEditor
		? <NetworkWithAccess {...props} />
		: <NetworkPanel {...props} />;
}

function NetworkWithAccess(props: NetworkProps) {
	const user = useLoginUser();
	const login = useLoginClient();
	const settings = useQueryClient();
	const refresh = async () => {
		await Promise.all([
			settings.invalidateQueries({ queryKey: ["setting"] }),
			login.invalidateQueries({ queryKey: ["login-user"] }),
		]);
	};
	return <NetworkPanel key={user.isAdmin ? user.viewer : "viewer"} {...props} refresh={user.isAdmin ? refresh : undefined} />;
}

function NetworkPanel({
	up, down, upSpeed, downSpeed, onToggleDisplayHidden, displayHiddenExpanded = false, refresh,
}: NetworkProps & { refresh?: () => Promise<void> }) {
	const { t } = useTranslation();
	const speed = useFeature("speed");
	const styled = speed.enabled && speed.overviewEnabled;
	const editor = useRateEditor(upSpeed, downSpeed, speed.overviewLayout, refresh);
	const contentRef = useNetworkTypeMotion(styled, editor.layout.totalFont, editor.layout.rateFont);
	const tapGate = useRef(createFiveTapGate());
	const tapIllustration = () => { if (tapGate.current(Date.now())) onToggleDisplayHidden?.(); };

	const brand = useFeature("branding");

	// @ts-expect-error DisableAnimatedMan is a global variable
	const disableAnimatedMan = window.DisableAnimatedMan as boolean;

	// @ts-expect-error CustomIllustration is a global variable
	const customIllustration = brand.enabled ? brand.illustration : window.CustomIllustration || "/animated-man.webp";

	const customBackgroundImage =
		(window.CustomBackgroundImage as string) !== ""
			? window.CustomBackgroundImage
			: undefined;

	return (
		<>
			<Card data-network-overview
				className={cn(
					"group ring-1 hover:ring-purple-500 dark:hover:ring-purple-600",
					{
						"bg-card/70": customBackgroundImage,
					},
				)}
			>
				<CardContent ref={contentRef} style={styled ? editor.style : undefined} className="flex h-full items-center relative px-6 py-3">
					<section className="flex flex-col gap-1 w-full">
						<div className="flex items-center w-full justify-between">
							<p className="text-sm font-medium md:text-base">
								{t("serverOverview.network")}
							</p>
						</div>
						<section data-re-totals={styled || undefined} className="flex items-start flex-row z-10 pr-0 gap-1">
							<NumericText
								data-network-direction="up"
								value={`↑${formatBytes(up)}`}
								className="sm:text-[12px] text-[10px] text-blue-800 dark:text-blue-400  text-nowrap font-medium"
							/>
							<NumericText
								data-network-direction="down"
								value={`↓${formatBytes(down)}`}
								className="sm:text-[12px] text-[10px]  text-purple-800 dark:text-purple-400  text-nowrap font-medium"
							/>
						</section>
						<section data-re-rates={styled || undefined} className="nz-overview-rate-row relative flex flex-col sm:flex-row -mr-1 sm:items-center items-start gap-1">
							<p className="text-[11px] flex items-center text-nowrap font-semibold">
								<NativeSpeed overview bytes={editor.up} direction="up" icon={<ArrowUpCircleIcon />}/>
							</p>
							<p className="text-[11px] flex items-center  text-nowrap font-semibold">
								<NativeSpeed overview bytes={editor.down} direction="down" icon={<ArrowDownCircleIcon />}/>
							</p>
							<span className="nz-rate-field" aria-hidden="true">
								{["up", "down"].map(flow => (
									<span key={flow} data-flow={flow}>
										{[2, 3, 4, 5].map(band => (
											<span key={band} className="nz-rate-band" data-band={band} />
										))}
									</span>
								))}
							</span>
						</section>
					</section>
					{refresh && <EditorButton editor={editor} />}
					{!disableAnimatedMan && (
                        <button
                            type="button"
                            className="absolute right-3 top-[-85px] z-50 w-20 scale-90 group-hover:opacity-50 md:scale-100 transition-all"
                            aria-label="页面插画"
                            aria-pressed={displayHiddenExpanded}
                            style={{touchAction:"manipulation",cursor:"pointer"}}
                            onClick={tapIllustration}
                            onKeyDown={event => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); }}
                        >
                            {import.meta.env.VITE_THEME_VARIANT === "paper" && !brand.enabled ? <PaperIllustration /> : <img className="w-full" alt="animated-man" draggable={false} src={customIllustration} loading="eager" />}
                        </button>
					)}
				</CardContent>
			</Card>
			{refresh && <RateEditor editor={editor} />}
		</>
	);
}
