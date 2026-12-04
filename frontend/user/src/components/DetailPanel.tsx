import { Activity, Suspense, useEffect, useState, type ReactNode } from "react";
import { LocalErrorBoundary } from "./LocalErrorBoundary";
import DetailSectionLoading from "./loading/DetailSectionLoading";

export default function DetailPanel({ children }: { children: ReactNode }) {
 return <div className="detail-pane-enter min-w-0 w-full">
  <LocalErrorBoundary><Suspense fallback={<DetailSectionLoading />}>{children}</Suspense></LocalErrorBoundary>
 </div>;
}

// Keep the mounted chart axes and current filters for this visit. Activity
// disconnects effects (including chart observers and polling) while away.
export function VisitedChartPanel({ active, children }: { active: boolean; children: ReactNode }) {
 const [visited, setVisited] = useState(false);
 useEffect(() => { if (active) setVisited(true); }, [active]);
 if (!active && !visited) return null;
 return <Activity mode={active ? "visible" : "hidden"}><DetailPanel>{children}</DetailPanel></Activity>;
}
