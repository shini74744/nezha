import { useTranslation } from "react-i18next";
import { useActiveIndicator } from "@/hooks/use-active-indicator";
import { cn } from "@/lib/utils";

export default function TabSwitch({
	tabs,
	currentTab,
	setCurrentTab,
	onTabIntent,
 labels,
}: {
	tabs: string[];
	currentTab: string;
	setCurrentTab: (tab: string) => void;
	onTabIntent?: (tab: string) => void;
 labels?: Record<string,string>;
}) {
	const { t, i18n } = useTranslation();
	const { containerRef, enableIndicatorAnimation, indicator, setItemRef } =
		useActiveIndicator(tabs, currentTab);
	const customBackgroundImage =
		(window.CustomBackgroundImage as string) !== ""
			? window.CustomBackgroundImage
			: undefined;
	return (
		<div className="z-50 flex max-w-full flex-col items-start overflow-x-auto overscroll-x-contain rounded-[50px] server-info-tab">
			<div
				data-detail-segments
				ref={containerRef}
				className={cn(
					"relative flex shrink-0 items-center gap-1 rounded-[50px] bg-stone-100 p-[3px] dark:bg-stone-800",
					{
						"bg-stone-100/70 dark:bg-stone-800/70": customBackgroundImage,
					},
				)}
			>
				{indicator && (
					<div
						className="active-indicator-fade-in motion-reduce:transition-none! motion-reduce:animate-none absolute left-0 top-0 z-10 content-center bg-white shadow-lg shadow-black/5 dark:bg-stone-700 dark:shadow-white/5"
						style={{
							borderRadius: 46,
							height: indicator.height,
							transform: `translate(${indicator.x}px, ${indicator.y}px)`,
							transition: indicator.shouldAnimate
								? "transform 150ms ease-out, width 150ms ease-out, height 150ms ease-out"
								: "none",
							width: indicator.width,
						}}
					/>
				)}
				{tabs.map((tab: string, index: number) => (
					<button
						type="button"
						key={tab}
						ref={setItemRef(index)}
						aria-pressed={currentTab === tab}
						onPointerEnter={() => onTabIntent?.(tab)}
						onPointerDown={() => onTabIntent?.(tab)}
						onFocus={() => onTabIntent?.(tab)}
						onClick={() => {
							onTabIntent?.(tab);
							if (currentTab !== tab) {
								enableIndicatorAnimation();
							}
							setCurrentTab(tab);
						}}
						className={cn(
							"relative cursor-pointer rounded-3xl px-2.5 py-2 text-[13px] font-semibold transition-colors duration-150 motion-reduce:transition-none ease-out hover:text-stone-950  hover:dark:text-stone-50",
							currentTab === tab
								? "text-black dark:text-white"
								: "text-stone-400 dark:text-stone-500",
						)}
					>
						<span className="relative z-20 flex items-center gap-1">
							<span className={cn("whitespace-nowrap", tab === "Connectivity" && "grid place-items-center")}>
                {tab === "Connectivity" && <>
                  <span aria-hidden="true" className="invisible col-start-1 row-start-1">{t("tabSwitch.Connectivity")}</span>
                  <span aria-hidden="true" className="invisible col-start-1 row-start-1">{t("tabSwitch.Latency", {defaultValue:i18n.language?.startsWith("zh")?"延迟":"Latency"})}</span>
                </>}
                <span className={cn(tab === "Connectivity" && "col-start-1 row-start-1")}>{labels?.[tab] || t(`tabSwitch.${tab}`, {defaultValue:tab==="Streaming"?"流媒体":tab==="ReturnRoute"?"回程":tab})}</span>
              </span>
						</span>
					</button>
				))}
			</div>
		</div>
	);
}
