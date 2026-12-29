"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] route error:", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center px-4 py-12 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lavender">
        Something broke
      </p>
      <h1 className="mt-2 font-display text-3xl text-ink">Couldn&apos;t open this page</h1>
      <p className="mt-3 text-sm text-ink-muted">
        We couldn’t load this view. Check your connection and try again.
      </p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
