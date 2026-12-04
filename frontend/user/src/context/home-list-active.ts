import { createContext, useContext } from "react";
export const HomeListActive = createContext(true);
export const useHomeListActive = () => useContext(HomeListActive);
// Card decorations can resume after the restored list has painted.
export const HomeCardLive = createContext(true);
export const useHomeCardLive = () => useContext(HomeCardLive);
