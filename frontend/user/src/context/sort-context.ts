import { createContext } from "react";

export const SORT_MENU_TYPES = [
	"default",
	"name",
	"uptime",
	"system",
	"cpu",
	"mem",
	"disk",
	"tcp",
	"udp",
	"up",
	"down",
	"up total",
	"down total",
] as const;

export const NEXT_DISK_SORT = {
	disk: "disk read",
	"disk read": "disk write",
	"disk write": "disk",
} as const;

export type SortType = (typeof SORT_MENU_TYPES)[number] | keyof typeof NEXT_DISK_SORT;
export const SORT_TYPES: SortType[] = [...SORT_MENU_TYPES, "disk read", "disk write"];

export type SortOrder = "asc" | "desc";

export const SORT_ORDERS: SortOrder[] = ["desc", "asc"];

export interface SortContextType {
	sortType: SortType;
	sortOrder: SortOrder;
	setSortType: (sortType: SortType) => void;
	setSortOrder: (sortOrder: SortOrder) => void;
}

export const SortContext = createContext<SortContextType | undefined>(
	undefined,
);
