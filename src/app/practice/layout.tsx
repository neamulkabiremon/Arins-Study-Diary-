"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import "./practice.css";
export default function PracticeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const path = usePathname();
  useEffect(() => {
    if (typeof PerformanceObserver === "undefined") return;
    const start = performance.now(),
      metrics: Record<string, number> = {};
    const obs = new PerformanceObserver((list) => {
      for (const item of list.getEntries()) {
        if (item.startTime < start) continue;
        const key =
          item.entryType === "event" ? "slowestInputMs" : "longestTaskMs";
        metrics[key] = Math.max(metrics[key] || 0, Math.round(item.duration));
      }
      try {
        sessionStorage.setItem(
          "frogo:performance:" + path,
          JSON.stringify(metrics),
        );
      } catch {}
    });
    for (const type of ["event", "longtask"])
      if (PerformanceObserver.supportedEntryTypes?.includes(type))
        obs.observe({ type });
    return () => obs.disconnect();
  }, [path]);
  return <div className="practice-space min-w-0">{children}</div>;
}
