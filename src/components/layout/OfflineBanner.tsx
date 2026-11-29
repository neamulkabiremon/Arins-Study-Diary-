"use client";

import { useEffect, useState } from "react";

/** Shows when the browser reports offline or after a failed network event. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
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
