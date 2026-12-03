import { useTranslation } from "react-i18next";
import { formatBillingCycle } from "@/lib/billing-cycle";
import { estimateRemainingValue } from "@/lib/billing-value";
import {
	cn,
	getDaysBetweenDatesWithAutoRenewal,
	type PublicNoteData,
} from "@/lib/utils";

import RemainPercentBar from "../../../../appearance/cards/RemainPercentBar";

let remainingAmountFormat: { language: string; formatter: Intl.NumberFormat } | undefined;

function formatRemainingAmount(value: number, language: string) {
	if (!remainingAmountFormat || remainingAmountFormat.language !== language) {
		remainingAmountFormat = {
			language,
			formatter: new Intl.NumberFormat(language, {
				minimumFractionDigits: 2,
				maximumFractionDigits: 2,
			}),
		};
	}
	return remainingAmountFormat.formatter.format(value);
}

export default function BillingInfo({ parsedData }: { parsedData: PublicNoteData }) {
	return useBillingInfo(parsedData);
}

export function useBillingInfo(parsedData: PublicNoteData | null) {
	const { t, i18n } = useTranslation();
	const language = i18n.resolvedLanguage || i18n.language;
	if (!parsedData?.billingDataMod) {
		return null;
	}

	const showPrice = parsedData.billingDataMod.showPrice !== "0";
	const showExpiry = parsedData.billingDataMod.showExpiry !== "0";
	let expiryError = false;
	const { cycle } = parsedData.billingDataMod;
	const amount = String(parsedData.billingDataMod.amount ?? "").trim();
	const paid = showPrice && !!amount && amount !== "0" && amount !== "-1";
	const cycleText = paid ? formatBillingCycle(cycle, language) : "";
	let priceTitle = "";
	let valueTitle: string | undefined;
	if (paid) {
		priceTitle = `${t("billingInfo.price")}: ${amount}/${cycleText}`;
		const remaining = estimateRemainingValue(parsedData.billingDataMod);
		if (remaining) {
			const valueText = formatRemainingAmount(remaining.value, language) + (remaining.unit ? " " + remaining.unit : "");
			valueTitle = `${priceTitle}\n${t("billingInfo.remainingValue", { defaultValue: "Estimated remaining value" })}: ≈${valueText}`;
		}
	}

	let isNeverExpire = false;
	let daysLeftObject = {
		days: 0,
		cycleLabel: "",
		remainingPercentage: 0,
	};
	const hasBillingDates =
		Boolean(parsedData.billingDataMod.startDate) ||
		Boolean(parsedData.billingDataMod.endDate);

	if (showExpiry && parsedData.billingDataMod.endDate) {
		if (parsedData.billingDataMod.endDate.startsWith("0000-00-00")) {
			isNeverExpire = true;
		} else {
			try {
				daysLeftObject = getDaysBetweenDatesWithAutoRenewal(
					parsedData.billingDataMod,
				);
			} catch {
				expiryError = true;
			}
		}
	}

	const lines = (
		<>
			{showPrice &&
				(paid ? (
					<p
						data-billing-price
						title={valueTitle ? undefined : priceTitle}
						className={cn("text-[10px] text-muted-foreground ")}
					>
						<span data-billing-price-label>{t("billingInfo.price")}: </span>
						{amount}/
						{cycleText}
					</p>
				) : amount === "0" ? (
					<p
						data-billing-price
						title={t("billingInfo.free")}
						className={cn("text-[10px] text-green-600 ")}
					>
						{t("billingInfo.free")}
					</p>
				) : amount === "-1" ? (
					<p
						data-billing-price
						title={t("billingInfo.usage-baseed")}
						className={cn("text-[10px] text-pink-600 ")}
					>
						{t("billingInfo.usage-baseed")}
					</p>
				) : null)}
			{showExpiry &&
				(expiryError ? (
					<div data-billing-expiry className="text-[10px] text-red-600">
						{t("billingInfo.remaining")}: {t("billingInfo.error")}
					</div>
				) : daysLeftObject.days >= 0 ? (
					<>
						{hasBillingDates && (
							<div
								data-billing-expiry
								className="text-[10px] text-muted-foreground"
							>
								{t("billingInfo.remaining")}:{" "}
								{isNeverExpire
									? t("billingInfo.indefinite")
									: `${daysLeftObject.days} ${t("billingInfo.days")}`}
							</div>
						)}
						{hasBillingDates && !isNeverExpire && (
							<RemainPercentBar
								className="mt-0.5"
								value={daysLeftObject.remainingPercentage * 100}
							/>
						)}
					</>
				) : (
					<p data-billing-expiry className="text-[10px] text-red-600">
						{t("billingInfo.expired")}: {daysLeftObject.days * -1}{" "}
						{t("billingInfo.days")}
					</p>
				))}
		</>
	);

	return valueTitle ? (
		<div data-billing-value title={valueTitle} className="contents">
			{lines}
		</div>
	) : lines;
}
