import { Suspense } from "react";
import { MoneyView } from "@/components/money/MoneyView";

export default function MoneyPage() {
  return (
    <Suspense
      fallback={<p className="mx-auto max-w-3xl text-sm text-ink-muted">Loading money…</p>}
    >
      <MoneyView />
    </Suspense>
  );
}
