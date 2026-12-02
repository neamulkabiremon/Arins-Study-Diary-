"use client";

import { useEffect, useMemo, useState } from "react";

const COLS = 18;
const ROWS = 18;

/** ChatGPT-style dotted canvas + % while Frog generates an image. */
export function FrogImageGenerating({ active }: { active: boolean }) {
  const [pct, setPct] = useState(3);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!active) {
      setPct(100);
      return;
    }
    setPct(4);
    setTick(0);
    const started = Date.now();
    const id = window.setInterval(() => {
      const elapsed = Date.now() - started;
      // Ease toward ~92% over ~22s (Bedrock image gen is usually faster).
      const target = Math.min(92, 4 + (1 - Math.exp(-elapsed / 9000)) * 90);
      setPct((p) => Math.max(p, Math.floor(target)));
      setTick((t) => t + 1);
    }, 120);
    return () => window.clearInterval(id);
  }, [active]);

  const glow = useMemo(() => {
    const set = new Set<number>();
    const wave = tick % (COLS * ROWS);
    for (let i = 0; i < 28; i++) {
      set.add((wave * 7 + i * 11) % (COLS * ROWS));
    }
    // Soft cluster near center
    const cx = Math.floor(COLS / 2);
    const cy = Math.floor(ROWS / 2);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy <= 5) {
          set.add((cy + dy) * COLS + (cx + dx));
        }
      }
    }
    return set;
  }, [tick]);

  return (
    <div
      className="relative mt-3 aspect-square w-full max-w-[min(100%,22rem)] overflow-hidden rounded-2xl border border-lavender-soft/60 bg-[#1a1b22] shadow-card"
      role="status"
      aria-live="polite"
      aria-label={`Generating image, ${pct}%`}
    >
      <div
        className="grid h-full w-full place-items-center p-5"
        style={{
          gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          const on = glow.has(i);
          return (
            <span
              key={i}
              className={[
                "block h-[3px] w-[3px] rounded-full sm:h-[4px] sm:w-[4px]",
                on
                  ? "bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,0.95)]"
                  : "bg-white/25",
              ].join(" ")}
            />
          );
        })}
      </div>
      <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold tabular-nums tracking-wide text-sky-200 backdrop-blur-sm">
        {pct}%
      </span>
    </div>
  );
}

export function looksLikeImageRequest(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (
    /\b(generate|draw|create|make|illustrate|paint|render|sketch)\b.{0,48}\b(image|picture|photo|illustration|art|drawing)\b/i.test(
      t,
    )
  ) {
    return true;
  }
  if (/\b(image|picture|photo|illustration) of\b/i.test(t)) return true;
  if (/^\/?image\b/i.test(t)) return true;
  return false;
}

export function contentHasEmbeddedImage(content: string): boolean {
  return /!\[[^\]]*]\(\s*data:image\//i.test(content);
}
