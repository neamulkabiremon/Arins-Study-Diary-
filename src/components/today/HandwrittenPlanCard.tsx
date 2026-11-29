"use client";

import { Button } from "@/components/ui/Button";

export function HandwrittenPlanCard({
  photoUrl,
  demo,
}: {
  photoUrl?: string | null;
  demo?: boolean;
}) {
  if (!photoUrl) {
    return (
      <section className="min-w-0 max-w-full rounded-[1.35rem] border border-lavender-soft bg-card p-5 shadow-card">
        <h2 className="font-display text-lg text-ink">Handwritten plan</h2>
        <p className="mt-2 text-sm text-ink-muted">
          No notebook photo linked for today.
        </p>
      </section>
    );
  }

  return (
    <section className="min-w-0 max-w-full rounded-[1.35rem] border border-lavender-soft bg-card p-4 shadow-card sm:p-5">
      <h2 className="mb-3 font-display text-lg text-ink">Handwritten plan</h2>
      {demo ? (
        <p className="mb-2 text-xs font-medium text-lavender">
          Labeled demo artwork — not a real photo
        </p>
      ) : null}
      {/*
        Absolute img so intrinsic 3–4k photo width cannot expand CSS grid /
        document width on iPhone (that zoom-out “tablet” look after hydrate).
      */}
      <div className="max-w-full overflow-hidden rounded-2xl border-[5px] border-white bg-ivory-deep shadow-soft">
        <div className="relative aspect-[3/4] w-full max-h-[32rem] overflow-hidden bg-ivory">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt="Handwritten plan"
            decoding="async"
            className="absolute inset-0 h-full w-full max-w-none object-contain"
          />
        </div>
      </div>
      <Button
        variant="secondary"
        fullWidth
        className="mt-4"
        onClick={() => window.open(photoUrl, "_blank", "noopener,noreferrer")}
      >
        View plan
      </Button>
    </section>
  );
}
