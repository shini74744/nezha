import { ArrowLeftRight, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NEXT_DISK_SORT, SORT_MENU_TYPES } from "@/context/sort-context";
import { useSort } from "@/hooks/use-sort";

function SortScrollHint() {
	const endRef = useRef<HTMLDivElement>(null);
	const [moreBelow, setMoreBelow] = useState(false);

	useEffect(() => {
		const end = endRef.current;
		if (!end?.parentElement || typeof IntersectionObserver === "undefined") return;
		const observer = new IntersectionObserver(([entry]) => setMoreBelow(!entry.isIntersecting), {
			root: end.parentElement,
		});
		observer.observe(end);
		return () => observer.disconnect();
	}, []);

	return <>
		<div ref={endRef} aria-hidden="true" className="pointer-events-none h-0" />
		{moreBelow && <div aria-hidden="true" className="pointer-events-none sticky bottom-0 z-10 h-0">
			<ChevronDown data-sort-scroll-hint className="absolute inset-x-0 bottom-0 mx-auto size-[18px] text-blue-600 opacity-75 dark:text-blue-400" />
		</div>}
	</>;
}

export default function SortMetricSelect({onOpenChange}: {onOpenChange?: (open: boolean) => void} = {}) {
	const { t } = useTranslation();
	const { sortType, setSortType, setSortOrder } = useSort();
	const triggerRef = useRef<HTMLButtonElement>(null);
	const pointerSelection = useRef(false);
	const diskMode = sortType === "disk read" || sortType === "disk write" ? sortType : "disk";
	const selectedItem = sortType === diskMode ? "disk" : sortType;
	return (
		// Sorting is a toolbar action, not a modal: keep page scrolling and its gutter intact.
		<DropdownMenu modal={false} onOpenChange={onOpenChange}>
			<DropdownMenuTrigger asChild>
				<button
					ref={triggerRef}
					type="button"
					data-sort-trigger
					data-sort-active={sortType !== "default" || undefined}
					onBlur={(event) => { delete event.currentTarget.dataset.pointerFocus; }}
					onKeyDown={() => {
						pointerSelection.current = false;
						if (triggerRef.current) delete triggerRef.current.dataset.pointerFocus;
					}}
					onPointerDown={() => { pointerSelection.current = true; }}
					aria-label="Sort metric"
					className="flex h-full w-auto min-w-0 items-center justify-between gap-1 rounded-r-full rounded-l-none border-0 bg-transparent py-0 pl-1.5 pr-3 text-sm text-inherit shadow-none data-[sort-active]:ring-2 data-[sort-active]:ring-blue-400/60 data-[sort-active]:ring-offset-0 outline-none -outline-offset-2 outline-current [&:focus-visible:not([data-pointer-focus])]:outline-2"
				>
					<span className="line-clamp-1">{t(`sort.types.${sortType.replace(/ /g, "_")}`)}</span>
					<ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				sideOffset={8}
				collisionPadding={12}
				onPointerDownCapture={() => { pointerSelection.current = true; }}
				onKeyDownCapture={() => { pointerSelection.current = false; }}
				onInteractOutside={(event) => {
					// Avoid a second dismissal when focus returns to a rapidly toggled trigger.
					if (triggerRef.current?.contains(event.target as Node)) event.preventDefault();
				}}
				className="server-sort-menu scrollbar-hidden z-[1001] max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-20 max-w-[calc(100vw-24px)] overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl border-stone-200/80 bg-white/95 p-1 text-stone-800 shadow-xl backdrop-blur-xl dark:border-white/15 dark:bg-stone-900/95 dark:text-stone-100"
			>
				<DropdownMenuRadioGroup value={selectedItem}>
					{SORT_MENU_TYPES.map((type) => (
						<DropdownMenuRadioItem
							key={type}
							value={type}
							onPointerMove={(event) => {
								if (event.pointerType === "mouse" && document.activeElement === event.currentTarget) {
									event.preventDefault();
								}
							}}
							onPointerLeave={(event) => {
								if (event.pointerType !== "mouse" || !(event.relatedTarget instanceof Element)) return;
								const next = event.relatedTarget.closest('[role="menuitemradio"]');
								// Moving straight to a sibling already transfers focus on entry.
								if (next && event.currentTarget.closest('[role="menu"]')?.contains(next)) {
									event.preventDefault();
								}
							}}
							onSelect={() => {
								// Radix restores focus after selection, even when a mouse picked the item.
								if (pointerSelection.current && triggerRef.current) triggerRef.current.dataset.pointerFocus = "";
								if (type === "disk" && selectedItem === "disk") {
									setSortType(NEXT_DISK_SORT[diskMode]);
								} else if (type !== sortType) {
									setSortType(type);
									if (type === "default") setSortOrder("desc");
								}
							}}
							className="my-0.5 min-h-8 cursor-pointer rounded-md py-1 px-2 font-medium [&>span.absolute]:hidden transition-none focus:bg-blue-50 focus:text-blue-700 data-[state=checked]:bg-blue-50 data-[state=checked]:text-blue-700 dark:focus:bg-white/10 dark:focus:text-white dark:data-[state=checked]:bg-blue-400/15 dark:data-[state=checked]:text-blue-200 [@media(pointer:coarse)]:min-h-11"
						>
							{t(`sort.types.${(type === "disk" ? diskMode : type).replace(/ /g, "_")}`)}
							{type === "disk" && <ArrowLeftRight aria-hidden="true" className="size-3 shrink-0 opacity-60" />}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
				<SortScrollHint />
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
