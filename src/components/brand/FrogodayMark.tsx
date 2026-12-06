import Link from "next/link";

type Props = {
  /** sidebar | header | hero */
  size?: "sm" | "md" | "lg";
  href?: string | null;
  tagline?: string | null;
  className?: string;
};

const SIZES = {
  sm: { icon: "h-9 w-9", title: "text-lg", gap: "gap-2.5" },
  md: { icon: "h-11 w-11", title: "text-xl", gap: "gap-3" },
  lg: { icon: "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]", title: "text-4xl sm:text-5xl", gap: "gap-4" },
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

  const rowClass = [
    "inline-flex max-w-full items-center",
    s.gap,
    className,
  ]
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

/** Centered hero for login — icon above wordmark. */
export function FrogodayHero({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/frogoday-icon.jpg"
        alt=""
        width={112}
        height={112}
        className="h-24 w-24 rounded-[1.75rem] object-cover shadow-soft ring-1 ring-lavender-mid/40 sm:h-28 sm:w-28"
      />
      <h1 className="mt-5 font-display text-[2.5rem] font-bold leading-none tracking-tight text-lavender-deep sm:text-5xl">
        Frogoday
      </h1>
      <p className="mt-3 text-sm font-semibold uppercase tracking-[0.16em] text-lavender">
        Frogo is with you
      </p>
      <p className="mx-auto mt-3 max-w-sm text-base leading-relaxed text-ink-muted">
        Plan tonight. One Frog first. Finish soft — no guilt.
      </p>
    </div>
  );
}
