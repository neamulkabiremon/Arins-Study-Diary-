"use client";

import { useId, useMemo } from "react";

const PALETTE = [
  "#8b6bb5",
  "#6a8f5a",
  "#c9a227",
  "#c45c4a",
  "#5c3d82",
  "#c9b6de",
  "#f0b7d0",
  "#6f657c",
];

function moneyShort(n: number) {
  const abs = Math.abs(Math.round(n));
  if (abs >= 100_000) return `${(n / 1000).toFixed(0)}k`;
  if (abs >= 10_000) return `${(n / 1000).toFixed(1)}k`;
  return Math.round(n).toLocaleString("en-BD");
}

function moneyFull(n: number) {
  return `${Math.round(n).toLocaleString("en-BD")} Tk`;
}

export function IncomeExpenseBars({
  incomeTk,
  expenseTk,
}: {
  incomeTk: number;
  expenseTk: number;
}) {
  const max = Math.max(incomeTk, expenseTk, 1);
  const incomePct = Math.round((incomeTk / max) * 100);
  const expensePct = Math.round((expenseTk / max) * 100);
  const net = incomeTk - expenseTk;

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-leaf">
            Income
          </span>
          <span className="font-display text-sm tabular-nums text-ink">
            {moneyFull(incomeTk)}
          </span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-leaf-soft/80">
          <div
            className="h-full rounded-full bg-leaf transition-[width] duration-700 ease-out"
            style={{ width: `${incomePct}%` }}
          />
        </div>
      </div>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-action">
            Expense
          </span>
          <span className="font-display text-sm tabular-nums text-ink">
            {moneyFull(expenseTk)}
          </span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-action-soft/80">
          <div
            className="h-full rounded-full bg-action transition-[width] duration-700 ease-out"
            style={{ width: `${expensePct}%` }}
          />
        </div>
      </div>
      <p className="text-xs text-ink-muted">
        Net{" "}
        <span
          className={[
            "font-semibold tabular-nums",
            net >= 0 ? "text-leaf" : "text-danger",
          ].join(" ")}
        >
          {net >= 0 ? "+" : ""}
          {moneyFull(net)}
        </span>
        {incomeTk > 0 ? (
          <>
            {" "}
            · spend rate{" "}
            <span className="font-semibold text-ink">
              {Math.round((expenseTk / incomeTk) * 100)}%
            </span>
          </>
        ) : null}
      </p>
    </div>
  );
}

export function CategoryDonut({
  items,
  title,
}: {
  items: Array<[string, number]>;
  title: string;
}) {
  const gradId = useId().replace(/:/g, "");
  const total = items.reduce((s, [, v]) => s + v, 0) || 1;
  const slices = useMemo(() => {
    const r = 42;
    const cx = 50;
    const cy = 50;
    let angle = -Math.PI / 2;
    return items.map(([label, value], i) => {
      const portion = value / total;
      const sweep = portion * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      angle += sweep;
      const x2 = cx + r * Math.cos(angle);
      const y2 = cy + r * Math.sin(angle);
      const large = sweep > Math.PI ? 1 : 0;
      const path =
        portion >= 0.999
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
          : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
      return {
        label,
        value,
        path,
        color: PALETTE[i % PALETTE.length],
        pct: Math.round(portion * 100),
      };
    });
  }, [items, total]);

  if (!items.length) {
    return (
      <p className="text-sm text-ink-muted">No category spend yet this month.</p>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="relative mx-auto h-40 w-40 shrink-0 sm:mx-0">
        <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
          <defs>
            <filter id={`soft-${gradId}`} x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.2" floodOpacity="0.12" />
            </filter>
          </defs>
          <g filter={`url(#soft-${gradId})`}>
            {slices.map((s) => (
              <path key={s.label} d={s.path} fill={s.color} opacity={0.95}>
                <title>
                  {s.label}: {moneyFull(s.value)} ({s.pct}%)
                </title>
              </path>
            ))}
          </g>
          <circle cx="50" cy="50" r="24" fill="#fff" />
          <text
            x="50"
            y="48"
            textAnchor="middle"
            className="fill-ink-muted"
            style={{ fontSize: "7px", fontWeight: 600 }}
          >
            {title}
          </text>
          <text
            x="50"
            y="58"
            textAnchor="middle"
            className="fill-ink"
            style={{ fontSize: "9px", fontWeight: 700 }}
          >
            {moneyShort(total)}
          </text>
        </svg>
      </div>
      <ul className="min-w-0 flex-1 space-y-2">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2 text-sm">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: s.color }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-ink-muted">
              {s.label === "CreditCardPayment" ? "Card payment" : s.label}
            </span>
            <span className="shrink-0 tabular-nums font-semibold text-ink">
              {moneyShort(s.value)}
              <span className="ml-1 text-[10px] font-medium text-ink-muted">
                {s.pct}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CategoryBars({ items }: { items: Array<[string, number]> }) {
  const max = Math.max(...items.map(([, v]) => v), 1);
  if (!items.length) return null;
  return (
    <div className="space-y-2.5">
      {items.map(([label, value], i) => {
        const pct = Math.round((value / max) * 100);
        const color = PALETTE[i % PALETTE.length];
        return (
          <div key={label}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate font-medium text-ink-muted">
                {label === "CreditCardPayment" ? "Card payment" : label}
              </span>
              <span className="shrink-0 tabular-nums font-semibold text-ink">
                {moneyFull(value)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-lavender-soft/70">
              <div
                className="h-full rounded-full transition-[width] duration-700 ease-out"
                style={{ width: `${pct}%`, background: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
