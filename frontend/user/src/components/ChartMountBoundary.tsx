import { useEffect, useRef, useState, type ReactNode } from "react";

import { queueDetailChart } from "@/lib/detail-chart-queue";

export default function ChartMountBoundary({ children }: { children: ReactNode }) {
 const [ready, setReady] = useState(false);
 const placeholder = useRef<HTMLDivElement>(null);
 const release = useRef<(() => void) | undefined>(undefined);
 useEffect(() => {
  const plot = placeholder.current;
  if (!plot) return;
  const admit = () => { release.current = queueDetailChart(() => setReady(true)); };
  const bounds = plot.getBoundingClientRect();
  if (typeof IntersectionObserver === "undefined" || (bounds.top <= window.innerHeight + 96 && bounds.bottom >= -96)) {
   admit();
   return () => release.current?.();
  }
  let watching = true;
  const observer = new IntersectionObserver(entries => {
   if (watching && entries.some(entry => entry.isIntersecting)) { watching = false; observer.disconnect(); admit(); }
  }, { rootMargin: "96px 0px" });
  observer.observe(plot);
  return () => { watching = false; observer.disconnect(); release.current?.(); };
 }, []);
 useEffect(() => {
  if (ready) release.current?.();
 }, [ready]);
 return ready ? children : <div ref={placeholder} data-chart-mount-pending className="h-full w-full animate-pulse motion-reduce:animate-none rounded bg-muted/30" aria-hidden />;
}
