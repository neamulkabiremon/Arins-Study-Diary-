"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CategoryBars,
  CategoryDonut,
  IncomeExpenseBars,
} from "@/components/money/MoneyCharts";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StickyToast } from "@/components/ui/StickyToast";
import {
  apiExport,
  apiMoneyAdvice,
  apiMoneyCreateTransaction,
  apiMoneyDeleteTransaction,
  apiMoneyExtract,
  apiMoneySetBudgets,
  apiMoneySetMonthLimit,
  apiMoneySummary,
  apiMoneyUpdateTransaction,
  apiUpload,
  hasApiBaseUrl,
} from "@/lib/api";
import { dhakaDateString } from "@/lib/dates";
import { downloadTextFile } from "@/lib/download";
import { budgetMonthKey, monthKeyLabel } from "@/lib/money-month";
import { getSessionUser } from "@/lib/session";
import type {
  MoneyExpenseCategory,
  MoneyKind,
  MoneyLedger,
  MoneyPerson,
  MoneySummary,
  MoneyTransaction,
} from "@/lib/types";

/** Shopping / life categories (budgets + usual expenses). */
const EXPENSE_CATEGORIES: MoneyExpenseCategory[] = [
  "Food",
  "Transport",
  "Housing",
  "Utilities",
  "Shopping",
  "Health",
  "Education",
  "Dating",
  "Personal",
  "Subscriptions",
  "Savings",
  "Other",
];

/** Includes paying the credit card bill from bank. */
const EXPENSE_CATEGORIES_ALL: MoneyExpenseCategory[] = [
  ...EXPENSE_CATEGORIES,
  "CreditCardPayment",
];

const INCOME_CATEGORIES = ["Salary", "Freelance", "Family", "Gift", "Other"] as const;

const CREDIT_CARD_LIMIT_FALLBACK = 1_000_000;

function txLedger(tx: MoneyTransaction): MoneyLedger {
  // Prefer API-resolved ledger; fall back to the same debit/credit rules.
  if (tx.ledger === "bank" || tx.ledger === "credit_card") return tx.ledger;
  if (tx.category === "CreditCardPayment") return "bank";
  const n = `${tx.note || ""} ${tx.category || ""}`;
  if (/pay(?:ing)?\s+credit\s*card|credit\s*card\s+(?:bill|payment)/i.test(n)) {
    return "bank";
  }
  if (/ending\s*5598|#?\*{2,}5598/i.test(n) && !/2713|4088-60/i.test(n)) {
    return "bank";
  }
  if (
    /4088-60|ending\s*2713|brac bank credit card\s*\(|brac credit card/i.test(n)
  ) {
    return "credit_card";
  }
  return "bank";
}

function todayDate() {
  return dhakaDateString();
}

function thisMonth() {
  return dhakaDateString().slice(0, 7);
}

function money(n: number) {
  return `${Math.round(n).toLocaleString("en-BD")} Tk`;
}

/** Clean title for Recent list / edit (merchant name). */
function txDisplayName(tx: MoneyTransaction): string {
  const raw = (tx.note || "").trim();
  if (!raw) return tx.category;
  const cleaned = raw
    .replace(/^Review\s*·\s*/i, "")
    .replace(/^BRAC\s+(card|debit|credit card|withdrawal)\s*·\s*/i, "")
    .replace(/\s*·\s*\[sms\]\s*$/i, "")
    .replace(/\s*·\s*USD\s+[\d.]+$/i, "")
    .replace(/\s*·\s*৳[\d,]+$/i, "")
    .replace(/\.\s*Post-transaction balance:.*$/i, "")
    .replace(/\.\s*Remaining balance.*$/i, "")
    .replace(/\.\s*Account balance after.*$/i, "")
    .replace(/\.\s*Available balance after.*$/i, "")
    .replace(/Converted to BDT.*$/i, "")
    .replace(/Converted to ~Tk.*$/i, "")
    .trim();
  // Prefer short head before long SMS prose
  const head = cleaned.split(/\s[·•]\s/)[0]?.trim() || cleaned;
  if (head.length <= 64) return head || tx.category;
  return `${head.slice(0, 61)}…`;
}

export function MoneyView() {
  const router = useRouter();
  const session = getSessionUser();
  const moneyFlag = session?.features?.money ?? true;
  const isAllowed = Boolean(session) && moneyFlag;

  const [person, setPerson] = useState<MoneyPerson>(
    () => (session?.role === "arin" ? "arin" : "emon"),
  );
  const [month, setMonth] = useState(thisMonth());
  const [summary, setSummary] = useState<MoneySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [view, setView] = useState<MoneyLedger>("bank");
  const [editId, setEditId] = useState<string | null>(null);
  const [kind, setKind] = useState<MoneyKind>("expense");
  const [amountTk, setAmountTk] = useState<number>(0);
  const [category, setCategory] = useState<string>("Food");
  const [ledger, setLedger] = useState<MoneyLedger>("bank");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayDate());
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [receiptConfidence, setReceiptConfidence] = useState<number | null>(null);
  const [sourceType, setSourceType] = useState<string | null>(null);
  const [balanceAfterTk, setBalanceAfterTk] = useState<number | null>(null);
  const [parsingReceipt, setParsingReceipt] = useState(false);
  const [moneyEnabled, setMoneyEnabled] = useState(true);

  const [budgetDraft, setBudgetDraft] = useState<Record<MoneyExpenseCategory, number>>(
    () =>
      Object.fromEntries(
        EXPENSE_CATEGORIES.map((c) => [c, 0]),
      ) as Record<MoneyExpenseCategory, number>,
  );
  const [savingBudget, setSavingBudget] = useState(false);
  const [monthLimitDraft, setMonthLimitDraft] = useState(0);
  const [savingMonthLimit, setSavingMonthLimit] = useState(false);

  const [advice, setAdvice] = useState<{ summary: string; actions: string[] } | null>(
    null,
  );
  const [adviceBusy, setAdviceBusy] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const categoryOptions =
    kind === "income"
      ? INCOME_CATEGORIES
      : ledger === "bank"
        ? EXPENSE_CATEGORIES_ALL
        : EXPENSE_CATEGORIES;

  const resetForm = useCallback(() => {
    setEditId(null);
    setKind("expense");
    setAmountTk(0);
    setCategory("Food");
    setLedger(view);
    setNote("");
    setDate(todayDate());
    setReceiptFile(null);
    setPasteText("");
    setReceiptConfidence(null);
    setSourceType(null);
    setBalanceAfterTk(null);
  }, [view]);

  const load = useCallback(async () => {
    if (!hasApiBaseUrl() || !isAllowed) return;
    setLoading(true);
    setError(null);
    try {
      setMoneyEnabled(session?.features?.money ?? true);
      const data = await apiMoneySummary(person, month);
      setSummary(data);
      setMonthLimitDraft(Math.max(0, Math.round(data.monthLimitTk ?? 0)));
      const next: Record<MoneyExpenseCategory, number> = Object.fromEntries(
        EXPENSE_CATEGORIES.map((c) => [c, 0]),
      ) as Record<MoneyExpenseCategory, number>;
      for (const b of data.budgets) next[b.category] = b.limitTk;
      setBudgetDraft(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load money data");
    } finally {
      setLoading(false);
    }
  }, [isAllowed, month, person, session?.features?.money]);

  useEffect(() => {
    if (!isAllowed) return;
    void load();
  }, [isAllowed, load]);

  const filteredRecent = useMemo(() => {
    if (!summary?.recent) return [];
    return summary.recent.filter((tx) => {
      const led = txLedger(tx);
      if (view === "credit_card") return led === "credit_card";
      // Bank tab: bank cash + income (always bank)
      return led === "bank";
    });
  }, [summary?.recent, view]);

  const topCategories = useMemo(() => {
    if (!summary) return [];
    const map =
      view === "credit_card"
        ? summary.creditCard?.byCategory || {}
        : summary.byCategory;
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [summary, view]);

  function startEdit(tx: MoneyTransaction) {
    const led = txLedger(tx);
    setEditId(tx.id);
    setKind(tx.kind);
    setAmountTk(tx.amountTk);
    setCategory(tx.category);
    setLedger(led);
    setView(led);
    setNote(txDisplayName(tx));
    setDate(tx.date);
    setReceiptFile(null);
    setReceiptConfidence(null);
    setBalanceAfterTk(
      typeof tx.balanceAfterTk === "number" ? tx.balanceAfterTk : null,
    );
    window.requestAnimationFrame(() => {
      document.getElementById("money-add-tx")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  async function submitTx() {
    if (!amountTk || amountTk <= 0) return;
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      let receiptFileId: string | null = null;
      if (receiptFile) {
        const uploaded = await apiUpload(receiptFile, undefined, "receipt");
        receiptFileId = uploaded.fileId || null;
      }
      const nextLedger: MoneyLedger =
        kind === "income" || category === "CreditCardPayment"
          ? "bank"
          : ledger;
      const body = {
        person,
        kind,
        amountTk,
        category,
        note: note.trim() || null,
        date,
        ledger: nextLedger,
        receiptFileId,
        ...(nextLedger === "bank" && balanceAfterTk != null
          ? { balanceAfterTk }
          : {}),
      };
      const ledgerMonth = budgetMonthKey({
        date: body.date,
        kind: body.kind,
        category: body.category,
      });
      if (editId) {
        await apiMoneyUpdateTransaction(editId, body);
        setOk(
          ledgerMonth !== body.date.slice(0, 7)
            ? `Updated — day 28+ books in ${monthKeyLabel(ledgerMonth)}.`
            : "Transaction updated.",
        );
      } else {
        await apiMoneyCreateTransaction(body);
        setOk(
          ledgerMonth !== body.date.slice(0, 7)
            ? `Added — day 28+ books in ${monthKeyLabel(ledgerMonth)}.`
            : "Transaction added.",
        );
      }
      resetForm();
      if (ledgerMonth !== month) {
        setMonth(ledgerMonth); // day 28+ → next month ledger
      } else {
        await load();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save transaction");
    } finally {
      setBusy(false);
    }
  }

  function onDelete(id: string) {
    setPendingDeleteId(id);
  }

  async function confirmDelete() {
    const id = pendingDeleteId;
    if (!id) return;
    setPendingDeleteId(null);
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      await apiMoneyDeleteTransaction(id);
      setOk("Transaction deleted.");
      if (editId === id) resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete transaction");
    } finally {
      setBusy(false);
    }
  }

  async function saveBudgets() {
    setSavingBudget(true);
    setError(null);
    setOk(null);
    try {
      await apiMoneySetBudgets({
        person,
        month,
        budgets: EXPENSE_CATEGORIES.map((c) => ({
          category: c,
          limitTk: Math.max(0, Math.round(budgetDraft[c] || 0)),
        })).filter((b) => b.limitTk > 0),
      });
      setOk("Budgets saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save budgets");
    } finally {
      setSavingBudget(false);
    }
  }

  async function saveMonthLimit() {
    setSavingMonthLimit(true);
    setError(null);
    setOk(null);
    try {
      const limitTk = Math.max(0, Math.round(monthLimitDraft || 0));
      await apiMoneySetMonthLimit({ person, month, limitTk });
      setOk(
        limitTk > 0
          ? `Monthly spend limit set to ${money(limitTk)}.`
          : "Monthly spend limit cleared.",
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save month limit",
      );
    } finally {
      setSavingMonthLimit(false);
    }
  }

  async function runSmartImport(file?: File | null) {
    if (!moneyEnabled) {
      setError("Money tracking is turned off for this person in Admin.");
      return;
    }
    const text = pasteText.trim();
    if (!file && !text) {
      setError("Paste an SMS/message or upload a screenshot/receipt first.");
      return;
    }
    setParsingReceipt(true);
    setError(null);
    setOk(null);
    try {
      const res = await apiMoneyExtract({
        person,
        file: file || receiptFile,
        text,
      });
      const d = res.draft;
      setKind(d.kind);
      setAmountTk(d.amountTk || 0);
      setCategory(d.category || (d.kind === "income" ? "Salary" : "Food"));
      const nextLed: MoneyLedger =
        d.ledger === "credit_card" ? "credit_card" : "bank";
      setLedger(nextLed);
      setView(nextLed);
      setDate(d.date || todayDate());
      setNote(d.note || d.merchant || "");
      if (file) setReceiptFile(file);
      setReceiptConfidence(d.confidence);
      setSourceType(d.sourceType || null);
      setBalanceAfterTk(
        nextLed === "bank" &&
          typeof d.balanceAfterTk === "number" &&
          d.balanceAfterTk >= 0
          ? Math.round(d.balanceAfterTk)
          : null,
      );
      setOk(
        `AI filled a ${d.kind} draft (${d.category} · ${nextLed === "credit_card" ? "credit card" : "bank"}${
          typeof d.balanceAfterTk === "number"
            ? ` · bal ${money(d.balanceAfterTk)}`
            : ""
        }). Review and Add.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not extract details");
    } finally {
      setParsingReceipt(false);
    }
  }

  async function askAdvice() {
    setAdviceBusy(true);
    setError(null);
    try {
      const res = await apiMoneyAdvice(person, month);
      setAdvice(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not get advice");
    } finally {
      setAdviceBusy(false);
    }
  }

  const dismissToast = useCallback(() => {
    setOk(null);
    setError(null);
  }, []);

  const hasTx = Boolean(filteredRecent.length || summary?.recent?.length);
  const hasBudgets = Boolean(summary?.budgets?.length);
  const cc = summary?.creditCard;
  const ledgerBudgetMonth = budgetMonthKey({
    date,
    kind,
    category,
  });
  const rollsNextMonth = ledgerBudgetMonth !== date.slice(0, 7);

  if (!isAllowed) {
    return (
      <Card className="mx-auto max-w-xl text-center" padding="lg">
        <h1 className="font-display text-2xl text-ink">Money is off</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Sign in with Money enabled in Admin, or turn the Money feature flag
          back on for your account.
        </p>
        <Button className="mt-4" onClick={() => router.push("/today")}>
          Go back
        </Button>
      </Card>
    );
  }

  const canSwitchPerson = session?.role === "emon";

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="animate-rise relative overflow-hidden rounded-[1.6rem] bg-gradient-to-br from-lavender-soft/90 via-card to-gold-soft/40 px-5 py-6 shadow-card sm:px-7 sm:py-7">
        <div
          className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-lavender/15 blur-2xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-16 left-10 h-36 w-36 rounded-full bg-leaf/10 blur-2xl"
          aria-hidden
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lavender-deep">
              Money ledger
            </p>
            <h1 className="mt-1 font-display text-[1.85rem] text-ink sm:text-4xl">
              {monthKeyLabel(month)}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-ink-muted">
              {view === "bank"
                ? "Bank cash, debit, and bill payments — day 28–31 books into next month."
                : "Credit card charges use the calendar month (1st–last). Outstanding = unpaid card balance; available = 10L − outstanding. Bill pay is under Bank."}{" "}
              Sync:{" "}
              <Link
                href="/plugins"
                className="font-semibold text-lavender-deep underline decoration-lavender-mid/60 underline-offset-2"
              >
                Plugins
              </Link>
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            {!loading && view === "bank" && summary?.currentBalanceTk != null ? (
              <div className="min-w-[10.5rem] rounded-2xl bg-white/70 px-4 py-3 ring-1 ring-lavender-mid/25 backdrop-blur-sm">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-leaf">
                  Current balance
                </p>
                <p className="mt-0.5 font-display text-2xl tabular-nums text-ink sm:text-[1.7rem]">
                  {money(summary.currentBalanceTk)}
                </p>
                {summary.balanceAsOf ? (
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    as of {summary.balanceAsOf}
                    {summary.balanceObservedTk != null &&
                    summary.balanceObservedTk !== summary.currentBalanceTk
                      ? ` · SMS ${money(summary.balanceObservedTk)}`
                      : ""}
                  </p>
                ) : null}
              </div>
            ) : null}
            {!loading && view === "credit_card" && cc ? (
              <div className="min-w-[10.5rem] rounded-2xl bg-white/70 px-4 py-3 ring-1 ring-lavender-mid/25 backdrop-blur-sm">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-lavender-deep">
                  Card available
                </p>
                <p className="mt-0.5 font-display text-2xl tabular-nums text-ink sm:text-[1.7rem]">
                  {money(cc.availableTk)}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  owed {money(cc.outstandingTk)}
                </p>
              </div>
            ) : null}
            <Button
              variant="secondary"
              className="!py-2"
              onClick={() => {
                void apiExport("money", month, person).then((res) =>
                  downloadTextFile(res.filename, res.csv, "text/csv"),
                );
              }}
            >
              Export CSV
            </Button>
          </div>
        </div>
      </header>

      <Card className="animate-rise-delay">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-2xl bg-lavender-soft/80 p-1 ring-1 ring-lavender-mid/30"
            role="tablist"
            aria-label="Ledger"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "bank"}
              onClick={() => {
                setView("bank");
                setLedger("bank");
              }}
              className={[
                "rounded-xl px-4 py-2 text-sm font-semibold transition",
                view === "bank"
                  ? "bg-lavender text-white shadow-sm"
                  : "text-lavender-deep hover:bg-white/60",
              ].join(" ")}
            >
              Bank
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "credit_card"}
              onClick={() => {
                setView("credit_card");
                setLedger("credit_card");
                if (category === "CreditCardPayment") setCategory("Other");
              }}
              className={[
                "rounded-xl px-4 py-2 text-sm font-semibold transition",
                view === "credit_card"
                  ? "bg-lavender text-white shadow-sm"
                  : "text-lavender-deep hover:bg-white/60",
              ].join(" ")}
            >
              Credit card
            </button>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-ink">
            Account
            <select
              value={person}
              onChange={(e) => setPerson(e.target.value as MoneyPerson)}
              disabled={!canSwitchPerson}
              className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5 disabled:opacity-70"
            >
              {canSwitchPerson ? (
                <>
                  <option value="emon">Emon</option>
                  <option value="arin">Arin</option>
                </>
              ) : (
                <option value={person}>
                  {person === "arin" ? "Arin" : "Emon"}
                </option>
              )}
            </select>
          </label>
          <label className="text-sm font-semibold text-ink">
            Month
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
            />
          </label>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading money">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="h-24 animate-pulse rounded-[1.35rem] bg-lavender-soft/50" />
            <div className="h-24 animate-pulse rounded-[1.35rem] bg-lavender-soft/40" />
            <div className="h-24 animate-pulse rounded-[1.35rem] bg-gold-soft/50" />
          </div>
          <div className="h-28 animate-pulse rounded-[1.35rem] bg-white/70 shadow-card" />
          <div className="h-40 animate-pulse rounded-[1.35rem] bg-lavender-soft/35" />
        </div>
      ) : (
        <>
          {view === "bank" ? (
            <>
              {summary?.currentBalanceTk == null ? (
                <Card className="animate-rise-delay border-dashed !bg-ivory/60">
                  <p className="text-sm text-ink-muted">
                    Current balance appears after the next bank SMS sync (or
                    paste an SMS that includes{" "}
                    <span className="font-semibold text-ink">Balance TK …</span>
                    ). Sync from{" "}
                    <Link
                      href="/plugins"
                      className="font-semibold text-lavender-deep underline"
                    >
                      Plugins
                    </Link>
                    .
                  </p>
                </Card>
              ) : null}
              <section
                className={[
                  "animate-rise-delay grid gap-3",
                  summary?.currentBalanceTk != null
                    ? "sm:grid-cols-2 lg:grid-cols-4"
                    : "sm:grid-cols-3",
                ].join(" ")}
              >
                {summary?.currentBalanceTk != null ? (
                  <MetricCard
                    label="Balance"
                    value={money(summary.currentBalanceTk)}
                    tone="leaf"
                    hint={
                      summary.balanceAsOf
                        ? `Latest books · ${summary.balanceAsOf}`
                        : "From latest bank SMS"
                    }
                  />
                ) : null}
                <MetricCard
                  label="Income"
                  value={money(summary?.totals.incomeTk ?? 0)}
                  tone="leaf"
                />
                <MetricCard
                  label="Expense"
                  value={money(summary?.totals.expenseTk ?? 0)}
                  tone="action"
                />
                <MetricCard
                  label="Net"
                  value={money(summary?.totals.netTk ?? 0)}
                  positive={(summary?.totals.netTk ?? 0) >= 0}
                />
              </section>

              <div className="animate-rise-delay-2 grid gap-4 lg:grid-cols-2">
                <Card className="relative overflow-hidden">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lavender">
                    Flow
                  </p>
                  <h2 className="mt-1 font-display text-xl text-ink">
                    Income vs expense
                  </h2>
                  <div className="mt-4">
                    <IncomeExpenseBars
                      incomeTk={summary?.totals.incomeTk ?? 0}
                      expenseTk={summary?.totals.expenseTk ?? 0}
                    />
                  </div>
                </Card>
                <Card className="relative overflow-hidden">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lavender">
                    Mix
                  </p>
                  <h2 className="mt-1 font-display text-xl text-ink">
                    Spend by category
                  </h2>
                  <div className="mt-4">
                    <CategoryDonut items={topCategories} title="Spend" />
                  </div>
                </Card>
              </div>

              <Card className="animate-rise-delay-2 relative overflow-hidden">
                <div
                  className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-lavender/10"
                  aria-hidden
                />
                <div className="relative flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ink">
                      Safe to spend (budget left)
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-lavender-deep">
                      {money(summary?.budgetLeftTk ?? 0)}
                    </p>
                  </div>
                  <label className="text-xs font-semibold text-ink">
                    Monthly limit (Tk)
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={monthLimitDraft || ""}
                        onChange={(e) =>
                          setMonthLimitDraft(Number(e.target.value) || 0)
                        }
                        className="w-36 rounded-xl border border-lavender-soft bg-white px-3 py-2 text-sm tabular-nums"
                        disabled={!moneyEnabled}
                        placeholder="e.g. 80000"
                      />
                      <Button
                        type="button"
                        disabled={savingMonthLimit || !moneyEnabled}
                        onClick={() => void saveMonthLimit()}
                      >
                        {savingMonthLimit ? "Saving…" : "Save"}
                      </Button>
                    </div>
                  </label>
                </div>
                <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-lavender-soft/65">
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${
                      (summary?.budgetLeftTk ?? 0) < 0
                        ? "bg-danger"
                        : "bg-lavender"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          ((summary?.budgetSpentTk ?? 0) /
                            Math.max(summary?.budgetTotalTk ?? 1, 1)) *
                            100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
                <p className="relative mt-2 text-xs text-ink-muted">
                  Budget {money(summary?.budgetTotalTk ?? 0)} · spent{" "}
                  {money(summary?.budgetSpentTk ?? 0)}
                  {!summary?.monthLimitSaved && (summary?.monthLimitTk ?? 0) > 0
                    ? " · suggested from last month — Save to lock this month"
                    : ""}
                  {(summary?.monthLimitTk ?? 0) <= 0
                    ? " · set a monthly limit once; edit anytime"
                    : ""}
                </p>
              </Card>
            </>
          ) : (
            <>
              <section className="animate-rise-delay grid gap-3 sm:grid-cols-3">
                <MetricCard
                  label="Charged (month)"
                  value={money(cc?.chargedTk ?? 0)}
                  tone="action"
                />
                <MetricCard
                  label="Paid from bank"
                  value={money(cc?.paidTk ?? 0)}
                  tone="leaf"
                />
                <MetricCard
                  label="Outstanding"
                  value={money(cc?.outstandingTk ?? 0)}
                />
              </section>
              <div className="animate-rise-delay-2 grid gap-4 lg:grid-cols-2">
                <Card>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lavender">
                    Limit
                  </p>
                  <h2 className="mt-1 font-display text-xl text-ink">
                    Available credit
                  </h2>
                  <p className="mt-3 font-display text-3xl tabular-nums text-lavender-deep">
                    {money(cc?.availableTk ?? CREDIT_CARD_LIMIT_FALLBACK)}
                  </p>
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-lavender-soft/65">
                    <div
                      className="h-full rounded-full bg-lavender transition-[width] duration-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((cc?.outstandingTk ?? 0) /
                              Math.max(
                                cc?.limitTk ?? CREDIT_CARD_LIMIT_FALLBACK,
                                1,
                              )) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-ink-muted">
                    Used {money(cc?.outstandingTk ?? 0)} of{" "}
                    {money(cc?.limitTk ?? CREDIT_CARD_LIMIT_FALLBACK)}
                  </p>
                </Card>
                <Card>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lavender">
                    Mix
                  </p>
                  <h2 className="mt-1 font-display text-xl text-ink">
                    Card spend by category
                  </h2>
                  <div className="mt-4">
                    <CategoryDonut items={topCategories} title="Card" />
                  </div>
                </Card>
              </div>
            </>
          )}

          {!moneyEnabled ? (
            <section className="rounded-2xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
              Money tracking is turned off for{" "}
              {person === "arin" ? "Arin" : "Emon"} in Admin. Turn it back on
              from Control panel feature switches.
            </section>
          ) : null}

          {!hasTx && moneyEnabled ? (
            <Card tone="lavender" className="animate-rise">
              <p className="font-display text-lg text-ink">Start this month</p>
              <p className="mt-1 text-sm text-ink-muted">
                Paste a salary SMS or upload a receipt screenshot — or add your
                first expense manually below. Set one category budget so safe-to-spend
                lights up.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  onClick={() =>
                    document.getElementById("money-smart-import")?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    })
                  }
                >
                  Smart import
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    document.getElementById("money-add-tx")?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    })
                  }
                >
                  Add manually
                </Button>
              </div>
            </Card>
          ) : null}

          <Card id="money-smart-import">
            <h2 className="font-display text-xl text-ink">Smart import (AI)</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Paste salary/bKash SMS text and/or upload receipt, SMS screenshot,
              or transaction screenshot. AI fills income or expense for you.
            </p>
            <label className="mt-3 block text-sm font-semibold text-ink">
              Paste message / SMS
              <textarea
                rows={3}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5 text-sm"
                placeholder="e.g. Your A/C ... credited by Tk 45000.00 on ... Salary"
                disabled={!moneyEnabled}
              />
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                disabled={parsingReceipt || !moneyEnabled}
                onClick={() => void runSmartImport()}
              >
                {parsingReceipt ? "Reading…" : "Extract from paste"}
              </Button>
              <label
                className={[
                  "inline-flex cursor-pointer items-center rounded-xl bg-lavender-soft px-3 py-2 text-xs font-semibold text-lavender-deep",
                  !moneyEnabled || parsingReceipt ? "pointer-events-none opacity-50" : "",
                ].join(" ")}
              >
                {parsingReceipt ? "Reading screenshot…" : "Upload screenshot / receipt"}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  disabled={!moneyEnabled || parsingReceipt}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void runSmartImport(file);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
            </div>
            {receiptFile ? (
              <p className="mt-2 text-xs text-ink-muted">
                Screenshot attached: {receiptFile.name}
              </p>
            ) : null}
          </Card>

          <Card id="money-add-tx">
            <h2 className="font-display text-xl text-ink">
              {editId ? "Edit name & details" : "Review & save transaction"}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              {editId
                ? "Change the name/label, category, or amount — then Update. Delete duplicates from the list below."
                : "After AI extract, check fields then save — or fill manually."}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-ink">
                Type
                <select
                  value={kind}
                  onChange={(e) => {
                    const next = e.target.value as MoneyKind;
                    setKind(next);
                    setCategory(next === "income" ? "Salary" : "Food");
                    if (next === "income") {
                      setLedger("bank");
                      setView("bank");
                    }
                  }}
                  className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                  disabled={!moneyEnabled}
                >
                  <option value="expense">Expense</option>
                  {view === "bank" ? (
                    <option value="income">Income</option>
                  ) : null}
                </select>
              </label>
              <label className="text-sm font-semibold text-ink">
                Pay with
                <select
                  value={
                    kind === "income" || category === "CreditCardPayment"
                      ? "bank"
                      : ledger
                  }
                  onChange={(e) => {
                    const next = e.target.value as MoneyLedger;
                    setLedger(next);
                    setView(next);
                    if (next === "credit_card" && category === "CreditCardPayment") {
                      setCategory("Other");
                    }
                  }}
                  className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                  disabled={!moneyEnabled || kind === "income"}
                >
                  <option value="bank">Bank / debit card</option>
                  <option value="credit_card">Credit card</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-ink">
                Amount (Tk)
                <input
                  type="number"
                  min={1}
                  value={amountTk || ""}
                  onChange={(e) => setAmountTk(Number(e.target.value))}
                  className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                  disabled={!moneyEnabled}
                />
              </label>
              <label className="text-sm font-semibold text-ink">
                Category
                <select
                  value={category}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCategory(next);
                    if (next === "CreditCardPayment") {
                      setLedger("bank");
                      setView("bank");
                    }
                  }}
                  className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                  disabled={!moneyEnabled}
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c === "CreditCardPayment" ? "Credit card payment" : c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-ink sm:col-span-2">
                Date
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                  disabled={!moneyEnabled}
                />
              </label>
            </div>
            <label className="mt-3 block text-sm font-semibold text-ink">
              Name / label
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                placeholder="e.g. Cursor, bKash top-up, ATM cash…"
                disabled={!moneyEnabled}
              />
            </label>
            {receiptConfidence != null ? (
              <p className="mt-2 text-xs text-ink-muted">
                AI confidence: {Math.round(receiptConfidence * 100)}%
                {sourceType ? ` · detected as ${sourceType}` : ""}
              </p>
            ) : null}
            {rollsNextMonth ? (
              <p className="mt-2 rounded-xl bg-lavender-soft/60 px-3 py-2 text-xs font-medium text-lavender-deep">
                Day 28–31 books under{" "}
                <span className="font-bold">{monthKeyLabel(ledgerBudgetMonth)}</span>{" "}
                (bank date stays {date}). Open that month in the picker to see it
                in Recent.
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                disabled={busy || !moneyEnabled}
                onClick={() => void submitTx()}
              >
                {editId ? "Update" : "Add"} transaction
              </Button>
              <Button variant="ghost" disabled={busy} onClick={resetForm}>
                Clear
              </Button>
            </div>
          </Card>

          {view === "bank" ? (
            <Card>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl text-ink">Category budgets</h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    Optional breakdown. Safe to spend uses your monthly limit
                    above
                    {!hasBudgets ? " — category caps are extra." : "."}
                  </p>
                </div>
                <Button disabled={savingBudget} onClick={() => void saveBudgets()}>
                  Save budgets
                </Button>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {EXPENSE_CATEGORIES.map((c) => (
                  <label key={c} className="text-sm font-semibold text-ink">
                    {c}
                    <input
                      type="number"
                      min={0}
                      value={budgetDraft[c] || ""}
                      onChange={(e) =>
                        setBudgetDraft((p) => ({
                          ...p,
                          [c]: Number(e.target.value) || 0,
                        }))
                      }
                      className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2"
                    />
                  </label>
                ))}
              </div>
            </Card>
          ) : null}

          {view === "bank" ? (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lavender">
                    Month review
                  </p>
                  <h2 className="mt-1 font-display text-xl text-ink">
                    AI accountant
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted">
                    Cashflow diagnosis, budget pressure, and three concrete
                    next steps in ৳.
                  </p>
                </div>
                <Button disabled={adviceBusy} onClick={() => void askAdvice()}>
                  {adviceBusy ? "Reviewing books..." : "Get advice"}
                </Button>
              </div>
              {advice ? (
                <div className="mt-4 space-y-3">
                  <div className="rounded-2xl bg-ivory/90 px-4 py-3 ring-1 ring-lavender-soft/80">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-lavender">
                      Accountant note
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink">
                      {advice.summary}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-lavender">
                      Do this week
                    </p>
                    <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink">
                      {advice.actions.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-ink-muted">
                  Run a professional review of this month’s bank ledger —
                  income vs lifestyle spend, budget overruns, and card risk.
                </p>
              )}
            </Card>
          ) : null}

          {topCategories.length ? (
            <Card>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lavender">
                Ranking
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">
                {view === "bank" ? "Biggest bank categories" : "Biggest card categories"}
              </h2>
              <div className="mt-4">
                <CategoryBars items={topCategories} />
              </div>
            </Card>
          ) : null}

          <Card>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lavender">
                  Activity
                </p>
                <h2 className="mt-1 font-display text-xl text-ink">
                  {view === "bank" ? "Recent bank transactions" : "Recent card charges"}
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  {view === "bank"
                    ? "Cash, debit, wallets, bill payments. Day 28–31 → next month."
                    : "Card purchases dated this calendar month (1 → last). Bill pay shows under Bank."}
                </p>
              </div>
              <p className="text-xs font-medium tabular-nums text-ink-muted">
                {filteredRecent.length} shown
              </p>
            </div>
            {filteredRecent.length ? (
              <ul className="mt-4 space-y-2">
                {filteredRecent.map((tx) => {
                  const name = txDisplayName(tx);
                  const fromPlugin = tx.source === "gmail";
                  const needsLabel =
                    tx.needsReview || Boolean(tx.note?.startsWith("Review ·"));
                  const income = tx.kind === "income";
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-ivory/80 px-3 py-3 ring-1 ring-lavender-soft/80 sm:px-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate font-semibold text-ink">{name}</p>
                          {needsLabel ? (
                            <span className="rounded-md bg-gold-soft/90 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ink">
                              Review
                            </span>
                          ) : null}
                          {fromPlugin ? (
                            <span className="rounded-md bg-lavender-soft px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-lavender-deep">
                              Gmail
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-ink-muted">
                          {tx.category === "CreditCardPayment"
                            ? "Credit card payment"
                            : tx.category}{" "}
                          · {tx.date}
                          {tx.monthKey && tx.monthKey !== tx.date.slice(0, 7)
                            ? ` · budget ${tx.monthKey}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
                        <div className="text-right">
                          <p
                            className={[
                              "font-display text-base tabular-nums sm:text-lg",
                              income ? "text-leaf" : "text-ink",
                            ].join(" ")}
                          >
                            {income ? "+" : "−"}
                            {money(tx.amountTk)}
                          </p>
                          {typeof tx.balanceAfterTk === "number" ? (
                            <p className="text-[11px] font-medium tabular-nums text-leaf">
                              Bal {money(tx.balanceAfterTk)}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            className="!px-2 !py-1 text-xs"
                            onClick={() => startEdit(tx)}
                          >
                            {needsLabel ? "Label" : "Edit"}
                          </Button>
                          <Button
                            variant="ghost"
                            className="!px-2 !py-1 text-xs text-danger"
                            onClick={() => void onDelete(tx.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-ink-muted">
                {view === "credit_card"
                  ? "No credit card charges yet — add with Pay with → Credit card, or sync from "
                  : "No bank transactions yet — sync from "}
                <Link href="/plugins" className="font-semibold text-lavender underline">
                  Plugins
                </Link>
                {view === "credit_card" ? "." : " or Add above."}
              </p>
            )}
          </Card>
        </>
      )}

      <StickyToast ok={ok} error={error} onDismiss={dismissToast} />
      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Delete transaction?"
        body="This cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Keep"
        danger
        busy={busy}
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

function MetricCard({
  label,
  value,
  positive,
  tone,
  hint,
}: {
  label: string;
  value: string;
  positive?: boolean;
  tone?: "leaf" | "action";
  hint?: string;
}) {
  const tint =
    tone === "leaf"
      ? "from-leaf-soft/50 to-card"
      : tone === "action"
        ? "from-action-soft/45 to-card"
        : "from-lavender-soft/40 to-card";
  return (
    <article
      className={[
        "relative overflow-hidden rounded-[1.35rem] bg-gradient-to-br px-4 py-4 shadow-card ring-1 ring-lavender-soft/70",
        tint,
      ].join(" ")}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
        {label}
      </p>
      <p
        className={[
          "mt-1.5 font-display text-2xl tabular-nums tracking-tight sm:text-[1.65rem]",
          positive == null
            ? "text-ink"
            : positive
              ? "text-leaf"
              : "text-danger",
        ].join(" ")}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-[11px] text-ink-muted">{hint}</p>
      ) : null}
    </article>
  );
}
