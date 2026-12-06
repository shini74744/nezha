import { useTranslation } from "react-i18next";
import { Loader } from "./loading/Loader";
import { safeLocalStorage } from "@/lib/storage";

export function HomeConnecting({
	language,
	pending,
}: {
	language?: string;
	pending: boolean;
}) {
	const { t } = useTranslation();
	const lng =
		safeLocalStorage.getItem("language") ||
		language ||
		import.meta.env.VITE_HOME_LOADING_LANGUAGE ||
		(pending ? "zh-CN" : undefined);
	return (
		<div
			role="status"
			data-home-pending
			className="flex min-h-96 flex-col items-center justify-center"
		>
			<div className="flex items-center gap-2 text-sm font-semibold">
				<Loader visible={true} />
				{t("info.websocketConnecting", { lng })}
			</div>
		</div>
	);
}
