import { useRef, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { safeSessionStorage } from "@/lib/storage";
import { PaperTool } from "@appearance/themes/paper/PaperTools";
import { Skeleton } from "@/components/ui/skeleton";

import { BackIcon } from "../Icon";

export { default as ServerDetailChartLoading } from "./DetailSectionLoading";

export function ServerDetailFrame({ title, className, recorded, children }: {
	title?: ReactNode;
	className?: string;
	recorded?: boolean;
	children?: ReactNode;
}) {
	const navigate = useNavigate();
	const { t } = useTranslation();
	const press = useRef<{ x: number; y: number } | null>(null);
	return (
		<div className={className ?? "mx-auto w-full max-w-5xl px-0"} data-offline-summary={recorded || undefined}>
			{import.meta.env.VITE_THEME_VARIANT === "paper" && <PaperTool kind="bookmark" className="paper-record-bookmark" />}
			<Link key="back" to="/" aria-label={t("error.backToHome")} className="relative flex flex-none cursor-pointer font-semibold leading-none items-center break-all tracking-tight text-xl gap-1 server-name isolate before:absolute before:-z-10 before:-left-3 before:top-1/2 before:size-11 before:-translate-y-1/2"
				onPointerDown={event => {
					if (title || !event.isPrimary || event.button !== 0) return;
					// Keep a stationary press on its link if the header moves when the first report arrives.
					press.current = { x: event.clientX, y: event.clientY };
					event.currentTarget.setPointerCapture?.(event.pointerId);
				}}
				onPointerMove={event => {
					if (!press.current || !event.currentTarget.hasPointerCapture?.(event.pointerId)) return;
					if (Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 8) {
						event.currentTarget.releasePointerCapture(event.pointerId);
						press.current = null;
					}
				}}
				onLostPointerCapture={() => { press.current = null; }}
				onClick={event => {
					if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
					if (safeSessionStorage.getItem("fromMainPage") === "true" && window.history.state?.idx !== 0) {
						event.preventDefault();
						navigate(-1);
					}
				}}>
				<BackIcon />
				{title ?? <Skeleton className="h-[20px] w-24 rounded-[5px] bg-muted-foreground/10 animate-none" />}
			</Link>
			{children ?? <Skeleton className="flex flex-wrap gap-2 h-[81px] w-1/2 mt-3 rounded-[5px] bg-muted-foreground/10 animate-none" />}
		</div>
	);
}

export { ServerDetailFrame as ServerDetailLoading };
