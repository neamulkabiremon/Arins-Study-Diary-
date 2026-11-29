"use client";

import {
  EXTRA_DATE_COST,
  nextEmonDateTier,
} from "@/lib/reward-rules";
import type { UserRole } from "@/lib/types";

export function PointsWalletCard({
  balance,
  earned,
  spent,
  monthEarned,
  extraDateCost = EXTRA_DATE_COST,
  monthProgressPct,
  role = "arin",
}: {
  balance: number;
  earned: number;
  spent: number;
  monthEarned: number;
  extraDateCost?: number;
  monthProgressPct: number;
  role?: UserRole;
}) {
  const next =
    role === "emon"
      ? nextEmonDateTier(balance)
      : { title: "extra date", cost: extraDateCost };
  const bankPct = Math.min(
    100,
    Math.round((balance / Math.max(next.cost, 1)) * 100),
  );

  return (
    <section className="animate-rise relative overflow-hidden rounded-[1.35rem] bg-lavender-soft/55 px-5 py-5">
      <div
        className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-lavender/15"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-10 left-10 h-24 w-24 rounded-full bg-gold-soft/50"
        aria-hidden
      />

      <div className="relative flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
            Points bank
          </p>
          <p className="mt-1 font-display text-4xl tabular-nums text-lavender-deep sm:text-5xl">
            {balance}
            <span className="ml-1.5 text-base font-sans font-semibold text-ink-muted">
              pts
            </span>
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Earned {earned} · spent {spent}
          </p>
        </div>
        <p className="pb-1 text-right text-xs font-medium text-lavender-deep">
          ≈ {balance} Tk
        </p>
      </div>

      <div className="relative mt-5">
        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
          <span className="text-ink-muted">
            {role === "emon"
              ? `Bank → ${next.title}`
              : "Bank → extra date"}
          </span>
          <span className="tabular-nums text-lavender-deep">
            {balance} / {next.cost}
          </span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-white/85">
          <div
            className="h-full rounded-full bg-lavender transition-[width] duration-500 ease-out"
            style={{ width: `${bankPct}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-ink-muted">
          This month earned {monthEarned} pts
          {role === "emon" && monthProgressPct > 0
            ? ` · ${Math.min(100, Math.round((balance / EXTRA_DATE_COST) * 100))}% to top tier`
            : null}
        </p>
      </div>
    </section>
  );
}
