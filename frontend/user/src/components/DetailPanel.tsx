import DetailSectionLoading from "@/components/loading/DetailSectionLoading";
import { LocalErrorBoundary } from "./LocalErrorBoundary";
import { useEffect, useState, type ReactNode } from "react";

// Paint the selected tab before mounting its pane. A deferred initial render
// can otherwise be restarted indefinitely by frequent live/appearance updates.
// The keyed boundary cancels obsolete work; individual plots retain their queue.
export default function DetailPanel({ children }: { children: ReactNode }) {
 const [ready, setReady] = useState(false);
 useEffect(() => {
  let task: ReturnType<typeof setTimeout> | undefined;
  const frame = requestAnimationFrame(() => { task = setTimeout(() => setReady(true), 0); });
  return () => { cancelAnimationFrame(frame); clearTimeout(task); };
 }, []);
 if (!ready) return <DetailSectionLoading />;
 return <div className="detail-pane-enter min-w-0 w-full"><LocalErrorBoundary>{children}</LocalErrorBoundary></div>;
}
