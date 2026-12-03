import { Suspense } from "react";
import { PluginsView } from "@/components/plugins/PluginsView";

export default function PluginsPage() {
  return (
    <Suspense
      fallback={
        <p className="mx-auto max-w-3xl text-sm text-ink-muted">Loading plugins…</p>
      }
    >
      <PluginsView />
    </Suspense>
  );
}
