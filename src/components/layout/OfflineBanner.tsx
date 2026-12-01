"use client";

import { useEffect, useState } from "react";

/**
 * Only show when a same-origin fetch fails.
 * Do not trust navigator.onLine alone — Safari/PWAs often report offline
 * while the page and API are still reachable.
 */
async function canReachApp(): Promise<boolean> {
  try {
    const res = await fetch(`/manifest.webmanifest?_=${Date.now()}`, {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;

    const probe = async () => {
      const ok = await canReachApp();
      if (!cancelled) setOffline(!ok);
    };

    const scheduleProbe = (ms = 0) => {
      window.clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void probe();
      }, ms);
    };

    // Start assuming online; only flip after a real failed probe.
    void probe();

    const onOnline = () => {
      setOffline(false);
      scheduleProbe(0);
    };
    const onOffline = () => {
      // Debounce flickers from tab blur / captive portals / iOS.
      scheduleProbe(900);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const interval = window.setInterval(() => void probe(), 45_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") scheduleProbe(0);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearTimeout(debounceTimer);
      window.clearInterval(interval);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-danger/20 bg-danger-soft px-4 py-2 text-center text-xs font-semibold text-danger"
    >
      You&apos;re offline — changes may not sync until you reconnect.
    </div>
  );
}
