import { isBuiltInFooterURL } from "@appearance/site/footer-network";
import { isTouchDevice } from "@appearance/site/native-hooks";
import {useFeature,useAppearanceLayout} from "@appearance/site/context";
import {NativeFooter} from "@appearance/site/widgets";
import {NativeMobileSponsor} from "@appearance/site/native-sponsor";
import { useQuery } from "@tanstack/react-query";
import type React from "react";
import { useTranslation } from "react-i18next";
import { fetchSetting } from "@/lib/nezha-api";

const Footer: React.FC<{hideNetwork?: boolean}> = ({hideNetwork = false}) => {
const nativeFooter=useFeature('footer');
const footerIP=useFeature('footerIP');
const layout=useAppearanceLayout(), sponsorFeature=useFeature("sponsor");
const desktop = !isTouchDevice();
const networkEnabled=!hideNetwork && footerIP.enabled && desktop && isBuiltInFooterURL(footerIP.url);
const networkSlot=nativeFooter.enabled && networkEnabled;
	const { t } = useTranslation();
	const isMac = /macintosh|mac os x/i.test(navigator.userAgent);

	const { data: settingData } = useQuery({
		queryKey: ["setting"],
		queryFn: () => fetchSetting(),
		refetchOnMount: true,
		refetchOnWindowFocus: true,
		retry: false,
	});

	return <div ref={layout.footer} style={{"--nz-footer-card-height": networkSlot ? "95px" : `${footerIP.height}px`, minHeight: !networkSlot && networkEnabled ? "var(--nz-footer-reserved-height, var(--nz-footer-card-height))" : undefined} as React.CSSProperties} data-desktop-footer={desktop ? "" : undefined} data-footer-network-slot={networkSlot ? "" : undefined} data-footer-region className={"nz-footer-region"+(sponsorFeature.enabled&&sponsorFeature.mobile?" nz-footer-with-sponsor":"")}>
		{nativeFooter.enabled ? <NativeFooter/> : (
		<footer className="mx-auto w-full max-w-5xl px-4 lg:px-0 pb-4 server-footer">
			<section className="flex flex-col">
				<section className="mt-1 flex items-center sm:flex-row flex-col justify-between gap-2 text-[13px] font-light tracking-tight text-neutral-600/50 dark:text-neutral-300/50 server-footer-name">
					<div className="flex items-center gap-1">
						&copy;2020-{new Date().getFullYear()}{" "}
						<a
							href={"https://github.com/naiba/nezha"}
							target="_blank"
							rel="noopener"
						>
							Nezha
						</a>
						<p>{settingData?.data?.version || ""}</p>
					</div>
					<div className="server-footer-theme flex flex-col items-center sm:items-end">
						<p className="mt-1 text-[13px] font-light tracking-tight text-neutral-600/50 dark:text-neutral-300/50">
							<kbd className="pointer-events-none mx-1 inline-flex h-4 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground opacity-100">
								{isMac ? <span className="text-xs">⌘</span> : "Ctrl "}K
							</kbd>
						</p>
						<section>
							{t("footer.themeBy")}
							<a
								href={import.meta.env.VITE_THEME_VARIANT === "paper" ? "https://github.com/shini74744/DDnezha" : "https://github.com/hamster1963/nezha-dash"}
								target="_blank"
								rel="noopener"
							>
								{import.meta.env.VITE_THEME_VARIANT === "paper" ? "纸间 · Paper" : "nezha-dash"}
							</a>
							{import.meta.env.VITE_GIT_HASH && (
								<a
									href={`${import.meta.env.VITE_THEME_VARIANT === "paper" ? "https://github.com/shini74744/DDnezha" : "https://github.com/hamster1963/nezha-dash-v1"}/commit/${import.meta.env.VITE_GIT_HASH}`}
									className="ml-1"
								>
									({import.meta.env.VITE_GIT_HASH})
								</a>
							)}
						</section>
					</div>
				</section>
			</section>
		</footer>
		)}
		<NativeMobileSponsor/>
	</div>;
};

export default Footer;
