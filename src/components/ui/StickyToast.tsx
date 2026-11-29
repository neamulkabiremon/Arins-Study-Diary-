"use client";

import { useEffect } from "react";

/** Fixed status banner above mobile nav — use for save/claim feedback. */
export function StickyToast({
  ok,
  error,
  onDismiss,
  autoHideMs = 4200,
}: {
  ok?: string | null;
  error?: string | null;
  onDismiss?: () => void;
  autoHideMs?: number;
}) {
  const message = error || ok;
  const isError = Boolean(error);

  useEffect(() => {
    if (!message || !onDismiss) return;
    const t = window.setTimeout(onDismiss, autoHideMs);
    return () => window.clearTimeout(t);
  }, [message, onDismiss, autoHideMs]);

  if (!message) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[4.75rem] z-50 flex justify-center px-4 lg:bottom-6"
      role={isError ? "alert" : "status"}
      aria-live="polite"
    >
      <div
        className={[
          "pointer-events-auto max-w-md animate-rise rounded-2xl px-4 py-3 text-sm font-semibold shadow-soft backdrop-blur-md",
          isError
            ? "border border-danger/25 bg-danger-soft/95 text-danger"
            : "border border-leaf/25 bg-leaf-soft/95 text-leaf",
        ].join(" ")}
      >
        {message}
      </div>
    </div>
  );
}
