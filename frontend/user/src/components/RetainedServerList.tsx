import { startTransition, useEffect, useState, type ReactNode } from "react";
import { HomeCardLive, HomeListActive } from "@/context/home-list-active";

// The list owns its existing rows while the detail is active. Its container
// handles visibility and tab order. Resume metric and decoration updates after
// the saved viewport has painted, including on a quick return during loading.
export function RetainedServerList({active, children}: {active: boolean; children: ReactNode}) {
 const [visited, setVisited] = useState(active);
 const [cardLive, setCardLive] = useState(active);
 useEffect(() => {
  if (!active) { setCardLive(false); return; }
  if (cardLive) return;
  let frame = requestAnimationFrame(() => {
   frame = requestAnimationFrame(() => startTransition(() => setCardLive(true)));
  });
  return () => cancelAnimationFrame(frame);
 }, [active, cardLive]);
 if (active && !visited) setVisited(true);
 if (!active && !visited) return null;
 return <HomeListActive.Provider value={active}>
  <HomeCardLive.Provider value={active && cardLive}>{children}</HomeCardLive.Provider>
 </HomeListActive.Provider>;
}
