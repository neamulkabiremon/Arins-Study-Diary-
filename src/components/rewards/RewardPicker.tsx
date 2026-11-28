"use client";

import { useEffect, useState } from "react";
import { CoffeeDate } from "@/components/illustrations/CoffeeDate";
import { TreatArt } from "@/components/illustrations/TreatArt";
import { Button } from "@/components/ui/Button";
import {
  apiCreateWishlistItem,
  apiListWishlist,
  hasApiBaseUrl,
} from "@/lib/api";
import {
  ARIN_TREAT_COST,
  CASH_MIN_WITHDRAW,
  EXTRA_DATE_COST,
  REWARD_LABELS,
  dateChoiceForRole,
} from "@/lib/reward-rules";
import { isLoggedIn } from "@/lib/session";
import type {
  DatePlanExtras,
  RewardChoice,
  UserRole,
  WishlistItem,
} from "@/lib/types";

const ARIN_TREATS: Array<
  Exclude<RewardChoice, "cash" | "date_with_emon" | "date_with_arin">
> = ["chocolate", "makeup", "outfit", "personal_gift"];

const TREAT_BLURB: Record<(typeof ARIN_TREATS)[number], string> = {
  chocolate: "Sweet study fuel",
  makeup: "Feel pretty after Frog",
  outfit: "Something new to wear",
  personal_gift: "A little surprise",
};

export type CashClaimExtras = {
  note?: string;
  paymentMethod?: "bkash" | "rocket" | "nagad" | "other";
  paymentNumber?: string;
  datePlan?: DatePlanExtras;
};

export function RewardPicker({
  balance,
  dateClaimedThisMonth,
  role = "arin",
  onClaim,
}: {
  balance: number;
  dateClaimedThisMonth: boolean;
  role?: UserRole;
  onClaim: (
    choice: RewardChoice,
    amount?: number,
    extras?: CashClaimExtras,
  ) => void;
}) {
  const [cashOpen, setCashOpen] = useState(false);
  const [cashAmount, setCashAmount] = useState(500);
  const [note, setNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "bkash" | "rocket" | "nagad" | "other"
  >("bkash");
  const [paymentNumber, setPaymentNumber] = useState("");
  const [confirmTreat, setConfirmTreat] = useState<
    (typeof ARIN_TREATS)[number] | null
  >(null);
  const [treatNote, setTreatNote] = useState("");
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [confirmDate, setConfirmDate] = useState(false);
  const [dateActivity, setDateActivity] = useState("Coffee date");
  const [dateWhen, setDateWhen] = useState("");
  const [datePlace, setDatePlace] = useState("");
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    if (!confirmTreat || !hasApiBaseUrl() || !isLoggedIn()) return;
    void apiListWishlist()
      .then((res) =>
        setWishlist(res.items.filter((i) => i.choice === confirmTreat)),
      )
      .catch(() => setWishlist([]));
  }, [confirmTreat]);

  const dateChoice = dateChoiceForRole(role);
  const dateLabel = REWARD_LABELS[dateChoice];
  const dateOk = !dateClaimedThisMonth && balance >= EXTRA_DATE_COST;
  const cashOk =
    Number.isFinite(cashAmount) &&
    cashAmount >= CASH_MIN_WITHDRAW &&
    cashAmount <= balance &&
    paymentNumber.trim().length >= 10;

  const treatCost = confirmTreat ? ARIN_TREAT_COST[confirmTreat] : 0;
  const treatLabel = confirmTreat ? REWARD_LABELS[confirmTreat] : "";

  function closeTreatConfirm() {
    if (claiming) return;
    setConfirmTreat(null);
    setTreatNote("");
  }

  async function submitTreat() {
    if (!confirmTreat || claiming || balance < treatCost) return;
    setClaiming(true);
    try {
      const label = treatNote.trim();
      if (
        label &&
        hasApiBaseUrl() &&
        isLoggedIn() &&
        !wishlist.some((w) => w.label.toLowerCase() === label.toLowerCase())
      ) {
        try {
          await apiCreateWishlistItem({ choice: confirmTreat, label });
        } catch {
          /* still claim */
        }
      }
      onClaim(confirmTreat, undefined, {
        note: label || undefined,
      });
      setConfirmTreat(null);
      setTreatNote("");
    } finally {
      setClaiming(false);
    }
  }

  function submitDate() {
    if (!dateOk || claiming || !dateActivity.trim() || !dateWhen.trim()) return;
    setClaiming(true);
    try {
      onClaim(role === "emon" ? "date_with_arin" : "date_with_emon", undefined, {
        datePlan: {
          activity: dateActivity.trim(),
          whenText: dateWhen.trim(),
          place: datePlace.trim() || null,
        },
        note: datePlace.trim() || undefined,
      });
      setConfirmDate(false);
      setDateWhen("");
      setDatePlace("");
    } finally {
      setClaiming(false);
    }
  }

  return (
    <section className="space-y-4">
      <button
        type="button"
        disabled={!dateOk}
        onClick={() => setConfirmDate(true)}
        className={[
          "w-full overflow-hidden rounded-[1.35rem] border border-lavender-soft bg-card text-left shadow-card transition",
          dateOk ? "hover:ring-2 hover:ring-lavender" : "cursor-not-allowed opacity-85",
        ].join(" ")}
      >
        <CoffeeDate className="h-40 w-full sm:h-44" />
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-lavender">
            Top reward · once a month
          </p>
          <h2 className="mt-1 font-display text-xl text-lavender-deep">
            {dateLabel}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Earned by studying — on top of normal dates. {EXTRA_DATE_COST} pts.
          </p>
          <span className="mt-3 inline-block text-sm font-semibold text-lavender">
            {dateClaimedThisMonth
              ? "Already claimed this month"
              : dateOk
                ? `Claim for ${EXTRA_DATE_COST} pts`
                : `Need ${EXTRA_DATE_COST} pts (have ${balance})`}
          </span>
        </div>
      </button>

      {role === "arin" ? (
        <>
          <div className="animate-rise-delay">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Treats
            </p>
            <div className="grid grid-cols-2 gap-3">
              {ARIN_TREATS.map((id) => {
                const cost = ARIN_TREAT_COST[id];
                const ok = balance >= cost;
                const need = Math.max(0, cost - balance);
                const pct = Math.min(100, Math.round((balance / cost) * 100));
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!ok}
                    onClick={() => {
                      setTreatNote("");
                      setConfirmTreat(id);
                    }}
                    className={[
                      "treat-tile overflow-hidden rounded-[1.25rem] text-left shadow-card",
                      ok
                        ? "bg-card ring-1 ring-lavender-soft"
                        : "cursor-not-allowed bg-card/70 opacity-70 ring-1 ring-lavender-soft/60",
                    ].join(" ")}
                  >
                    <TreatArt id={id} className="h-[5.5rem] w-full sm:h-28" animate={ok} />
                    <div className="space-y-1 px-3 pb-3 pt-2">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="font-display text-base text-lavender-deep">
                          {REWARD_LABELS[id]}
                        </span>
                        <span className="text-xs font-bold text-lavender">
                          {cost}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-muted">
                        {ok ? TREAT_BLURB[id] : `Need ${need} more pts`}
                      </p>
                      {!ok ? (
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ivory-deep">
                          <div
                            className="h-full rounded-full bg-lavender-mid"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCashOpen(true)}
            disabled={balance < CASH_MIN_WITHDRAW}
            className="treat-tile flex w-full items-center justify-between rounded-2xl bg-lavender-soft/55 px-4 py-3.5 text-left disabled:cursor-not-allowed disabled:opacity-50"
          >
            <div>
              <p className="text-sm font-bold text-lavender-deep">
                Withdraw cash
              </p>
              <p className="text-xs text-ink-muted">
                1 pt = 1 Tk · min {CASH_MIN_WITHDRAW}
              </p>
            </div>
            <span className="text-sm font-semibold text-lavender">Open</span>
          </button>
        </>
      ) : (
        <p className="rounded-2xl bg-lavender-soft/40 px-4 py-3 text-sm text-ink-muted">
          Finish your checklist to bank points toward a date with Arin.
        </p>
      )}

      {confirmTreat ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-4 sm:items-center"
          role="dialog"
          aria-modal
          aria-label={`Confirm ${treatLabel}`}
          onClick={closeTreatConfirm}
        >
          <div
            className="animate-menu-pop w-full max-w-md overflow-hidden rounded-2xl bg-card shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <TreatArt id={confirmTreat} className="h-36 w-full sm:h-40" />
            <div className="border-b border-lavender-soft px-5 py-4">
              <p className="font-display text-lg text-ink">
                Claim {treatLabel}?
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                Spend{" "}
                <span className="font-semibold text-ink">{treatCost} pts</span>.
                Balance after: {balance - treatCost}.
              </p>
            </div>
            <div className="space-y-3 px-5 py-4">
              {wishlist.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold text-ink-muted">
                    Your wish-list
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {wishlist.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setTreatNote(w.label)}
                        className={[
                          "rounded-full px-3 py-1 text-xs font-semibold",
                          treatNote === w.label
                            ? "bg-lavender text-white"
                            : "bg-lavender-soft text-lavender-deep",
                        ].join(" ")}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <label className="block text-sm font-semibold text-ink">
                {confirmTreat === "chocolate"
                  ? "Which chocolate?"
                  : confirmTreat === "makeup"
                    ? "What makeup?"
                    : confirmTreat === "outfit"
                      ? "What outfit?"
                      : "Details (optional)"}
                <input
                  type="text"
                  value={treatNote}
                  onChange={(e) => setTreatNote(e.target.value)}
                  placeholder={
                    confirmTreat === "chocolate"
                      ? "e.g. Dairy Milk, KitKat…"
                      : "Optional note for Emon"
                  }
                  className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5 outline-none focus:border-lavender focus:ring-2 focus:ring-lavender-soft"
                  autoFocus
                />
              </label>
              <p className="text-[11px] text-ink-muted">
                Saved picks stay on your wish-list for next time.
              </p>
            </div>
            <div className="flex gap-2 border-t border-lavender-soft px-5 py-3">
              <Button
                variant="ghost"
                className="flex-1"
                disabled={claiming}
                onClick={closeTreatConfirm}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={claiming || balance < treatCost}
                onClick={() => void submitTreat()}
              >
                Confirm −{treatCost}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmDate ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-4 sm:items-center"
          role="dialog"
          aria-modal
          aria-label={`Confirm ${dateLabel}`}
          onClick={() => !claiming && setConfirmDate(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl bg-card shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-lavender-soft px-5 py-4">
              <p className="font-display text-lg text-ink">Plan the date</p>
              <p className="mt-1 text-sm text-ink-muted">
                Spend {EXTRA_DATE_COST} pts for {dateLabel}. Once per month ·
                balance after {balance - EXTRA_DATE_COST}.
              </p>
            </div>
            <div className="space-y-3 px-5 py-4">
              <label className="block text-sm font-semibold">
                Activity
                <input
                  value={dateActivity}
                  onChange={(e) => setDateActivity(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
                  placeholder="Coffee, walk, movie…"
                />
              </label>
              <label className="block text-sm font-semibold">
                When
                <input
                  value={dateWhen}
                  onChange={(e) => setDateWhen(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
                  placeholder="Saturday evening"
                />
              </label>
              <label className="block text-sm font-semibold">
                Place (optional)
                <input
                  value={datePlace}
                  onChange={(e) => setDatePlace(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
                  placeholder="Cafe name / area"
                />
              </label>
            </div>
            <div className="flex gap-2 border-t border-lavender-soft px-5 py-3">
              <Button
                variant="ghost"
                className="flex-1"
                disabled={claiming}
                onClick={() => setConfirmDate(false)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={
                  claiming ||
                  !dateOk ||
                  !dateActivity.trim() ||
                  !dateWhen.trim()
                }
                onClick={submitDate}
              >
                Confirm −{EXTRA_DATE_COST}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {cashOpen ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-4 sm:items-center"
          role="dialog"
          aria-modal
          aria-label="Cash withdraw"
          onClick={() => setCashOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl bg-card shadow-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-lavender-soft px-5 py-4">
              <p className="font-display text-lg text-ink">Cash withdraw</p>
              <p className="text-xs text-ink-muted">
                Balance {balance} pts · Emon gets an email
              </p>
            </div>
            <div className="space-y-3 px-5 py-4">
              <label className="block text-sm font-semibold">
                Points / Tk
                <input
                  type="number"
                  min={CASH_MIN_WITHDRAW}
                  max={balance}
                  step={50}
                  value={cashAmount}
                  onChange={(e) => setCashAmount(Number(e.target.value))}
                  className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5 outline-none focus:border-lavender focus:ring-2 focus:ring-lavender-soft"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {[100, 500, 1000, 3000].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="rounded-full bg-lavender-soft/70 px-3 py-1 text-xs font-semibold text-lavender-deep"
                    onClick={() => setCashAmount(Math.min(n, balance || n))}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">
                  Send via
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(
                        e.target.value as "bkash" | "rocket" | "nagad" | "other",
                      )
                    }
                    className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
                  >
                    <option value="bkash">bKash</option>
                    <option value="rocket">Rocket</option>
                    <option value="nagad">Nagad</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="block text-sm font-semibold">
                  Number
                  <input
                    type="tel"
                    inputMode="numeric"
                    placeholder="01XXXXXXXXX"
                    value={paymentNumber}
                    onChange={(e) => setPaymentNumber(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
                  />
                </label>
              </div>
              <label className="block text-sm font-semibold">
                Note
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1 block w-full resize-none rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
                />
              </label>
            </div>
            <div className="flex gap-2 border-t border-lavender-soft px-5 py-3">
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => setCashOpen(false)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={!cashOk}
                onClick={() => {
                  onClaim("cash", cashAmount, {
                    note: note.trim() || undefined,
                    paymentMethod,
                    paymentNumber: paymentNumber.trim(),
                  });
                  setCashOpen(false);
                }}
              >
                Withdraw {cashAmount} Tk
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
