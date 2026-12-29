"use client";

import { EXTRA_DATE_COST, EMON_DATE_TIERS } from "@/lib/reward-rules";
import type { UserRole } from "@/lib/types";

export function PointsWalletCard({
  balance,
  earned,
  spent,
  monthEarned,
  extraDateCost = EXTRA_DATE_COST,
  claimed = [],
  role = "arin",
}: {
  balance: number;
  earned: number;
  spent: number;
  monthEarned: number;
  extraDateCost?: number;
  claimed?: readonly string[];
  role?: UserRole;
}) {
  const available = EMON_DATE_TIERS.filter((t) => !claimed.includes(t.choice));
  const next =
    role === "emon"
      ? (available.find((t) => t.cost > balance) ?? available.at(-1))
      : claimed.includes("date_with_emon")
        ? undefined
        : { title: "Extra date", cost: extraDateCost };
  const pct = next
    ? Math.max(0, Math.min(100, Math.floor((100 * balance) / next.cost)))
    : 100;
  return (
    <section className="rounded-3xl bg-gradient-to-br from-lavender-soft via-[#f5edfc] to-gold-soft/60 p-5 ring-1 ring-lavender-soft">
      <div className="flex justify-between gap-3 items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-lavender-deep">
            Available points
          </p>
          <p className="font-display text-4xl text-lavender-deep tabular-nums">
            {balance.toLocaleString("en-US")}{" "}
            <span className="text-lg">pts</span>
          </p>
        </div>
        <div className="text-sm text-right">
          <strong className="block text-lg tabular-nums">
            +{monthEarned.toLocaleString("en-US")}
          </strong>
          This month
        </div>
      </div>
      {next ? (
        <div className="mt-4 rounded-2xl bg-white/70 p-3">
          <div className="flex justify-between text-sm font-semibold gap-2">
            <span>{next.title}</span>
            <span>{pct}%</span>
          </div>
          <div className="my-2 h-2 bg-lavender-soft rounded-full">
            <div
              className="h-full bg-lavender rounded-full"
              style={{ width: pct + "%" }}
            />
          </div>
          <p className="text-xs">
            {balance >= next.cost
              ? "Ready to plan"
              : (next.cost - balance).toLocaleString("en-US") +
                " more points"}{" "}
            · {next.cost.toLocaleString("en-US")} pts total
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm">All date options claimed this month.</p>
      )}
      <p className="mt-3 text-xs text-ink-muted">
        All time · {earned.toLocaleString("en-US")} earned ·{" "}
        {spent.toLocaleString("en-US")} spent
        {role !== "emon" ? " · ≈ " + balance + " Tk" : ""}
      </p>
    </section>
  );
}
