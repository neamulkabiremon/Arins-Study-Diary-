"use client";

import type { MoodKind } from "@/lib/types";

const OPTIONS: Array<{ id: MoodKind; label: string; hint: string }> = [
  { id: "tired", label: "Tired", hint: "Gentle day" },
  { id: "okay", label: "Okay", hint: "Steady" },
  { id: "sharp", label: "Sharp", hint: "Go deep" },
];

export function MoodCheckIn({
  value,
  onChange,
}: {
  value: MoodKind | null;
  onChange: (mood: MoodKind) => void;
}) {
  return (
    <section
      aria-label="Today's energy"
      className="rounded-2xl bg-lavender-soft/40 px-4 py-3"
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
        How&apos;s your energy?
      </p>
      <div className="mt-2 flex gap-2">
        {OPTIONS.map((o) => {
          const active = value === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onChange(o.id)}
              className={[
                "flex-1 rounded-xl px-2 py-2.5 text-center transition",
                active
                  ? "bg-lavender text-white shadow-soft"
                  : "bg-white/80 text-ink ring-1 ring-lavender-soft hover:bg-lavender-soft/60",
              ].join(" ")}
            >
              <span className="block text-sm font-bold">{o.label}</span>
              <span
                className={[
                  "block text-[10px]",
                  active ? "text-white/80" : "text-ink-muted",
                ].join(" ")}
              >
                {o.hint}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
