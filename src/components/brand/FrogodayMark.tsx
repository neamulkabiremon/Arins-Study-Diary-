"use client";

import Link from "next/link";
import { PipMascotGif } from "@/components/illustrations/PipMascot";

type Props = {
  size?: "sm" | "md" | "lg";
  href?: string | null;
  tagline?: string | null;
  className?: string;
};

const SIZES = {
  sm: { icon: "h-9 w-9", title: "text-lg", gap: "gap-2.5" },
  md: { icon: "h-11 w-11", title: "text-[1.35rem]", gap: "gap-3" },
  lg: {
    icon: "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]",
    title: "text-4xl sm:text-5xl",
    gap: "gap-4",
  },
} as const;

/**
 * Duo-style mark: frog icon + live Frogoday wordmark (never a cream-box lockup JPG).
 */
export function FrogodayMark({
  size = "md",
  href = "/today",
  tagline = "Frogo · one Frog first",
  className = "",
}: Props) {
  const s = SIZES[size];
  const inner = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/frogoday-icon.jpg"
        alt=""
        width={72}
        height={72}
        className={`${s.icon} shrink-0 rounded-[1.15rem] object-cover shadow-soft ring-1 ring-lavender-mid/35`}
      />
      <span className="min-w-0 text-left">
        <span
          className={`block font-display font-bold leading-none tracking-tight text-lavender-deep ${s.title}`}
        >
          Frogoday
        </span>
        {tagline ? (
          <span className="mt-1 block text-[11px] font-semibold tracking-wide text-ink-muted sm:text-xs">
            {tagline}
          </span>
        ) : null}
      </span>
    </>
  );

  const rowClass = ["inline-flex max-w-full items-center", s.gap, className]
    .filter(Boolean)
    .join(" ");

  if (href) {
    return (
      <Link href={href} className={rowClass} aria-label="Frogoday home">
        {inner}
      </Link>
    );
  }

  return <div className={rowClass}>{inner}</div>;
}

/** Login hero — animated Frogo + Frogoday wordmark (Duo energy). */
export function FrogodayHero({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <div className="relative">
        <div
          className="pointer-events-none absolute -inset-6 rounded-full bg-gradient-to-br from-lavender-soft/80 via-leaf-soft/40 to-gold-soft/50 blur-2xl"
          aria-hidden
        />
        <div className="relative flex h-[7.5rem] w-[7.5rem] items-center justify-center rounded-[2rem] bg-gradient-to-br from-lavender-soft/90 to-white shadow-soft ring-1 ring-lavender-mid/40 sm:h-36 sm:w-36 sm:rounded-[2.25rem]">
          <PipMascotGif
            size="lg"
            mood="wave"
            media="video"
            className="!h-[5.5rem] !w-[5.5rem] drop-shadow-sm sm:!h-28 sm:!w-28"
          />
        </div>
      </div>

      <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.2em] text-lavender">
        Frogoday
      </p>
      <h1 className="mt-2 font-display text-[2.75rem] font-bold leading-none tracking-tight text-lavender-deep sm:text-5xl">
        Frogo is with you
      </h1>
      <p className="mx-auto mt-4 max-w-[20rem] text-base leading-relaxed text-ink-muted">
        Plan tonight. One Frog first. Finish soft — no guilt.
      </p>
    </div>
  );
}
