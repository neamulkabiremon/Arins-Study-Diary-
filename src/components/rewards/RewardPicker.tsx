"use client";

import { useEffect, useState } from "react";
import { CoffeeDate } from "@/components/illustrations/CoffeeDate";
import { TreatArt } from "@/components/illustrations/TreatArt";
import { Button } from "@/components/ui/Button";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import {
  apiCreateWishlistItem,
  apiListWishlist,
  hasApiBaseUrl,
} from "@/lib/api";
import {
  ARIN_TREAT_COST,
  CASH_MIN_WITHDRAW,
  EMON_DATE_TIERS,
  EMON_TREAT_COST,
  EXTRA_DATE_COST,
  REWARD_LABELS,
  nextEmonDateTier,
} from "@/lib/reward-rules";
import { isLoggedIn } from "@/lib/session";
import type {
  DatePlanExtras,
  RewardChoice,
  UserRole,
  WishlistItem,
} from "@/lib/types";

const ARIN_TREATS: Array<
  Exclude<
    RewardChoice,
    | "cash"
    | "date_with_emon"
    | "date_tour_arin"
    | "date_room_arin"
    | "date_with_arin"
  >
> = ["chocolate", "makeup", "outfit", "personal_gift"];

const TREAT_BLURB: Record<(typeof ARIN_TREATS)[number], string> = {
  chocolate: "Sweet study fuel",
  makeup: "Feel pretty after Frog",
  outfit: "Something new to wear",
  personal_gift: "A little surprise",
};

type EmonDateChoice = keyof typeof EMON_TREAT_COST;

const TIER_PLACEHOLDERS: Record<
  EmonDateChoice,
  { activity: string; when: string; place: string }
> = {
  date_tour_arin: {
    activity: "Day tour / travel",
    when: "This weekend",
    place: "Where you're going",
  },
  date_room_arin: {
    activity: "Private evening together",
    when: "Saturday night",
    place: "Our place",
  },
  date_with_arin: {
    activity: "Full intimate date night",
    when: "When she's free",
    place: "Somewhere special",
  },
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
  claimedChoicesThisMonth = [],
  role = "arin",
  claimBusy = false,
  onClaim,
}: {
  balance: number;
  dateClaimedThisMonth: boolean;
  claimedChoicesThisMonth?: RewardChoice[];
  role?: UserRole;
  /** Parent API mutex — keeps confirm buttons disabled until claim finishes. */
  claimBusy?: boolean;
  onClaim: (
    choice: RewardChoice,
    amount?: number,
    extras?: CashClaimExtras,
  ) => void | Promise<void>;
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
  const [confirmDate, setConfirmDate] = useState<EmonDateChoice | "date_with_emon" | null>(
    null,
  );
  const [dateActivity, setDateActivity] = useState("Coffee date");
  const [dateWhen, setDateWhen] = useState("");
  const [datePlace, setDatePlace] = useState("");
  const [claiming, setClaiming] = useState(false);
  const busy = claiming || claimBusy;

  useEffect(() => {
    if (!confirmTreat || !hasApiBaseUrl() || !isLoggedIn()) return;
    void apiListWishlist()
      .then((res) =>
        setWishlist(res.items.filter((i) => i.choice === confirmTreat)),
      )
      .catch(() => setWishlist([]));
  }, [confirmTreat]);

  const cashOk =
    Number.isFinite(cashAmount) &&
    cashAmount >= CASH_MIN_WITHDRAW &&
    cashAmount <= balance &&
    paymentNumber.trim().length >= 10;

  const treatCost = confirmTreat ? ARIN_TREAT_COST[confirmTreat] : 0;
  const treatLabel = confirmTreat ? REWARD_LABELS[confirmTreat] : "";

  const confirmCost =
    confirmDate === "date_with_emon"
      ? EXTRA_DATE_COST
      : confirmDate
        ? EMON_TREAT_COST[confirmDate]
        : 0;
  const confirmLabel = confirmDate ? REWARD_LABELS[confirmDate] : "";

  function closeTreatConfirm() {
    if (busy) return;
    setConfirmTreat(null);
    setTreatNote("");
  }

  const treatTrapRef = useFocusTrap(Boolean(confirmTreat), closeTreatConfirm);
  const cashTrapRef = useFocusTrap(cashOpen && !busy, () => {
    if (!busy) setCashOpen(false);
  });

  async function submitTreat() {
    if (!confirmTreat || claiming || claimBusy || balance < treatCost) return;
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
      await onClaim(confirmTreat, undefined, {
        note: label || undefined,
      });
      setConfirmTreat(null);
      setTreatNote("");
    } finally {
      setClaiming(false);
    }
  }

  function openDateConfirm(choice: EmonDateChoice | "date_with_emon") {
    if (choice === "date_with_emon") {
      setDateActivity("Coffee date");
    } else {
      const ph = TIER_PLACEHOLDERS[choice];
      setDateActivity(ph.activity);
    }
    setDateWhen("");
    setDatePlace("");
    setConfirmDate(choice);
  }

  async function submitDate() {
    if (
      !confirmDate ||
      claiming ||
      claimBusy ||
      !dateActivity.trim() ||
      !dateWhen.trim() ||
      balance < confirmCost
    ) {
      return;
    }
    if (
      confirmDate !== "date_with_emon" &&
      claimedChoicesThisMonth.includes(confirmDate)
    ) {
      return;
    }
    if (confirmDate === "date_with_emon" && dateClaimedThisMonth) return;

    setClaiming(true);
    try {
      await onClaim(confirmDate, undefined, {
        datePlan: {
          activity: dateActivity.trim(),
          whenText: dateWhen.trim(),
          place: datePlace.trim() || null,
        },
        note: datePlace.trim() || undefined,
      });
      setConfirmDate(null);
      setDateWhen("");
      setDatePlace("");
    } finally {
      setClaiming(false);
    }
  }

  if (role === "emon") {
    const nextTier = nextEmonDateTier(balance);
    const nextPct = Math.min(
      100,
      Math.round((balance / Math.max(nextTier.cost, 1)) * 100),
    );
    const claimedSet = new Set(claimedChoicesThisMonth);

    return (
      <section className="space-y-4">
        <div className="overflow-hidden rounded-[1.35rem] border border-lavender-soft bg-card shadow-card">
          <CoffeeDate className="h-36 w-full sm:h-40" />
          <div className="space-y-3 px-5 py-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-lavender">
                Your date ladder
              </p>
              <h2 className="mt-1 font-display text-xl text-lavender-deep">
                Study → unlock dates with Arin
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Three tiers. Each once a month. Earn points by finishing your
                checklist.
              </p>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                <span className="text-ink-muted">
                  Next · {nextTier.title}
                </span>
                <span className="tabular-nums text-lavender-deep">
                  {balance} / {nextTier.cost}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-ivory-deep">
                <div
                  className="h-full rounded-full bg-lavender transition-[width] duration-500 ease-out"
                  style={{ width: `${nextPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-ink-muted">
                {balance >= nextTier.cost
                  ? `${nextTier.title} is ready to claim`
                  : `${nextTier.cost - balance} pts to unlock ${nextTier.title}`}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {EMON_DATE_TIERS.map((tier, index) => {
            const claimed = claimedSet.has(tier.choice);
            const affordable = balance >= tier.cost;
            const ok = !claimed && affordable;
            const need = Math.max(0, tier.cost - balance);
            const pct = Math.min(
              100,
              Math.round((balance / Math.max(tier.cost, 1)) * 100),
            );
            const isTop = index === EMON_DATE_TIERS.length - 1;

            return (
              <button
                key={tier.choice}
                type="button"
                disabled={!ok}
                onClick={() => openDateConfirm(tier.choice)}
                className={[
                  "w-full overflow-hidden rounded-[1.25rem] text-left shadow-card transition",
                  ok
                    ? "bg-card ring-2 ring-lavender hover:bg-lavender-soft/20"
                    : claimed
                      ? "bg-leaf/10 ring-1 ring-leaf/40"
                      : "cursor-not-allowed bg-card/80 opacity-90 ring-1 ring-lavender-soft",
                ].join(" ")}
              >
                <div className="flex items-stretch gap-0">
                  <div
                    className={[
                      "flex w-14 shrink-0 flex-col items-center justify-center px-2 py-4 text-center sm:w-16",
                      claimed
                        ? "bg-leaf/20"
                        : ok
                          ? "bg-lavender"
                          : "bg-lavender-soft/70",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "font-display text-2xl tabular-nums sm:text-3xl",
                        ok || claimed ? "text-white" : "text-lavender-deep",
                        claimed ? "!text-leaf" : "",
                      ].join(" ")}
                    >
                      {index + 1}
                    </span>
                    <span
                      className={[
                        "mt-0.5 text-[9px] font-bold uppercase tracking-wide",
                        ok ? "text-white/90" : claimed ? "text-leaf" : "text-lavender-deep/70",
                      ].join(" ")}
                    >
                      {tier.cost}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 px-4 py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-lavender">
                          {tier.vibe}
                          {isTop ? " · monthly top" : ""}
                        </p>
                        <h3 className="mt-0.5 font-display text-lg text-lavender-deep">
                          {tier.title}
                        </h3>
                      </div>
                      <span className="shrink-0 rounded-full bg-lavender-soft/80 px-2.5 py-0.5 text-xs font-bold tabular-nums text-lavender-deep">
                        {tier.cost} pts
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ink-muted">{tier.blurb}</p>
                    <p className="mt-2 text-sm font-semibold text-lavender-deep">
                      {claimed
                        ? "Claimed this month ✓"
                        : ok
                          ? "Ready — claim now"
                          : `Need ${need} more pts`}
                    </p>
                    {!claimed && !ok ? (
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ivory-deep">
                        <div
                          className="h-full rounded-full bg-lavender-mid transition-[width] duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <p className="px-1 text-center text-xs text-ink-muted">
          Each tier once per month · finishing every task banks up to 100 pts/day
        </p>

        {confirmDate && confirmDate !== "date_with_emon" ? (
          <DateConfirmModal
            label={confirmLabel}
            cost={confirmCost}
            balance={balance}
            claiming={busy}
            activity={dateActivity}
            when={dateWhen}
            place={datePlace}
            activityPlaceholder={TIER_PLACEHOLDERS[confirmDate].activity}
            whenPlaceholder={TIER_PLACEHOLDERS[confirmDate].when}
            placePlaceholder={TIER_PLACEHOLDERS[confirmDate].place}
            onActivity={setDateActivity}
            onWhen={setDateWhen}
            onPlace={setDatePlace}
            onClose={() => !busy && setConfirmDate(null)}
            onConfirm={() => void submitDate()}
            canConfirm={
              !busy &&
              balance >= confirmCost &&
              !!dateActivity.trim() &&
              !!dateWhen.trim()
            }
          />
        ) : null}
      </section>
    );
  }

  const arinDateOk = !dateClaimedThisMonth && balance >= EXTRA_DATE_COST;

  return (
    <section className="space-y-4">
      <button
        type="button"
        disabled={!arinDateOk}
        onClick={() => openDateConfirm("date_with_emon")}
        className={[
          "w-full overflow-hidden rounded-[1.35rem] border border-lavender-soft bg-card text-left shadow-card transition",
          arinDateOk
            ? "hover:ring-2 hover:ring-lavender"
            : "cursor-not-allowed opacity-85",
        ].join(" ")}
      >
        <CoffeeDate className="h-40 w-full sm:h-44" />
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-lavender">
            Top reward · once a month
          </p>
          <h2 className="mt-1 font-display text-xl text-lavender-deep">
            {REWARD_LABELS.date_with_emon}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Earned by studying — on top of normal dates. {EXTRA_DATE_COST} pts.
          </p>
          <span className="mt-3 inline-block text-sm font-semibold text-lavender">
            {dateClaimedThisMonth
              ? "Already claimed this month"
              : arinDateOk
                ? `Claim for ${EXTRA_DATE_COST} pts`
                : `Need ${EXTRA_DATE_COST} pts (have ${balance})`}
          </span>
        </div>
      </button>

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
                    <span className="text-xs font-bold text-lavender">{cost}</span>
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
          <p className="text-sm font-bold text-lavender-deep">Withdraw cash</p>
          <p className="text-xs text-ink-muted">
            1 pt = 1 Tk · min {CASH_MIN_WITHDRAW}
          </p>
        </div>
        <span className="text-sm font-semibold text-lavender">Open</span>
      </button>

      {confirmTreat ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 p-4 sm:items-center"
          role="presentation"
          onClick={closeTreatConfirm}
        >
          <div
            ref={treatTrapRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Confirm ${treatLabel}`}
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
                disabled={busy}
                onClick={closeTreatConfirm}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={busy || balance < treatCost}
                onClick={() => void submitTreat()}
              >
                Confirm −{treatCost}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmDate === "date_with_emon" ? (
        <DateConfirmModal
          label={REWARD_LABELS.date_with_emon}
          cost={EXTRA_DATE_COST}
          balance={balance}
          claiming={busy}
          activity={dateActivity}
          when={dateWhen}
          place={datePlace}
          activityPlaceholder="Coffee, walk, movie…"
          whenPlaceholder="Saturday evening"
          placePlaceholder="Cafe name / area"
          onActivity={setDateActivity}
          onWhen={setDateWhen}
          onPlace={setDatePlace}
          onClose={() => !busy && setConfirmDate(null)}
          onConfirm={() => void submitDate()}
          canConfirm={
            !busy &&
            arinDateOk &&
            !!dateActivity.trim() &&
            !!dateWhen.trim()
          }
        />
      ) : null}

      {cashOpen ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 p-4 sm:items-center"
          role="presentation"
          onClick={() => {
            if (!busy) setCashOpen(false);
          }}
        >
          <div
            ref={cashTrapRef}
            role="dialog"
            aria-modal="true"
            aria-label="Cash withdraw"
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
                disabled={busy}
                onClick={() => setCashOpen(false)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={!cashOk || busy}
                onClick={() => {
                  void (async () => {
                    if (busy || !cashOk) return;
                    setClaiming(true);
                    try {
                      await onClaim("cash", cashAmount, {
                        note: note.trim() || undefined,
                        paymentMethod,
                        paymentNumber: paymentNumber.trim(),
                      });
                      setCashOpen(false);
                    } finally {
                      setClaiming(false);
                    }
                  })();
                }}
              >
                {busy ? "Withdrawing…" : `Withdraw ${cashAmount} Tk`}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function DateConfirmModal({
  label,
  cost,
  balance,
  claiming,
  activity,
  when,
  place,
  activityPlaceholder,
  whenPlaceholder,
  placePlaceholder,
  onActivity,
  onWhen,
  onPlace,
  onClose,
  onConfirm,
  canConfirm,
}: {
  label: string;
  cost: number;
  balance: number;
  claiming: boolean;
  activity: string;
  when: string;
  place: string;
  activityPlaceholder: string;
  whenPlaceholder: string;
  placePlaceholder: string;
  onActivity: (v: string) => void;
  onWhen: (v: string) => void;
  onPlace: (v: string) => void;
  onClose: () => void;
  onConfirm: () => void;
  canConfirm: boolean;
}) {
  const trapRef = useFocusTrap(true, claiming ? undefined : onClose);
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 p-4 sm:items-center"
      role="presentation"
      onClick={claiming ? undefined : onClose}
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Confirm ${label}`}
        className="animate-menu-pop w-full max-w-md overflow-hidden rounded-2xl bg-card shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-lavender-soft px-5 py-4">
          <p className="font-display text-lg text-ink">Plan · {label}</p>
          <p className="mt-1 text-sm text-ink-muted">
            Spend {cost} pts · once this month · balance after {balance - cost}.
          </p>
        </div>
        <div className="space-y-3 px-5 py-4">
          <label className="block text-sm font-semibold">
            Activity
            <input
              value={activity}
              onChange={(e) => onActivity(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
              placeholder={activityPlaceholder}
              autoFocus
            />
          </label>
          <label className="block text-sm font-semibold">
            When
            <input
              value={when}
              onChange={(e) => onWhen(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
              placeholder={whenPlaceholder}
            />
          </label>
          <label className="block text-sm font-semibold">
            Place (optional)
            <input
              value={place}
              onChange={(e) => onPlace(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-lavender-mid/50 bg-white px-3 py-2.5"
              placeholder={placePlaceholder}
            />
          </label>
        </div>
        <div className="flex gap-2 border-t border-lavender-soft px-5 py-3">
          <Button
            variant="ghost"
            className="flex-1"
            disabled={claiming}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            className="flex-1"
            disabled={!canConfirm}
            onClick={onConfirm}
          >
            Confirm −{cost}
          </Button>
        </div>
      </div>
    </div>
  );
}
