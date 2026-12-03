import { useTranslation } from "react-i18next";

export default function DetailSectionLoading() {
	const { t } = useTranslation();
	return (
		<div data-detail-section-loading role="status" className="rounded-xl border bg-card/70 p-5 text-sm text-muted-foreground">
			{t("serverDetail.loading", { defaultValue: t("serviceTracker.loading") })}
		</div>
	);
}
