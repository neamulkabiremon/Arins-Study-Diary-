"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StickyToast } from "@/components/ui/StickyToast";
import {
  apiExport,
  apiGmailAuthUrl,
  apiGmailDisconnect,
  apiGmailStatus,
  apiGmailSync,
  apiMoneyAdvice,
  apiMoneyCreateTransaction,
  apiMoneyDeleteTransaction,
  apiMoneyExtract,
  apiMoneySetBudgets,
  apiMoneySummary,
  apiMoneyUpdateTransaction,
  apiUpload,
  hasApiBaseUrl,
  type GmailStatus,
} from "@/lib/api";
import { dhakaDateString } from "@/lib/dates";
import { downloadTextFile } from "@/lib/download";
import { budgetMonthKey, monthKeyLabel } from "@/lib/money-month";
import { getSessionUser } from "@/lib/session";
import type {
  MoneyExpenseCategory,
  MoneyKind,
  MoneyPerson,
  MoneySummary,
  MoneyTransaction,
} from "@/lib/types";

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
  "Other",
];

const INCOME_CATEGORIES = ["Salary", "Freelance", "Family", "Gift", "Other"] as const;

function todayDate() {
  return dhakaDateString();
}

function thisMonth() {
  return dhakaDateString().slice(0, 7);
}

function money(n: number) {
  return `${Math.round(n).toLocaleString("en-BD")} Tk`;
}

export function MoneyView() {
  const router = useRouter();
  const searchParams = useSearchParams();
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

  const [editId, setEditId] = useState<string | null>(null);
  const [kind, setKind] = useState<MoneyKind>("expense");
  const [amountTk, setAmountTk] = useState<number>(0);
  const [category, setCategory] = useState<string>("Food");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayDate());
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [pasteText, setPasteText] = useState("");
  const [receiptConfidence, setReceiptConfidence] = useState<number | null>(null);
  const [sourceType, setSourceType] = useState<string | null>(null);
  const [parsingReceipt, setParsingReceipt] = useState(false);
  const [moneyEnabled, setMoneyEnabled] = useState(true);

  const [budgetDraft, setBudgetDraft] = useState<Record<MoneyExpenseCategory, number>>(
    () =>
      Object.fromEntries(
        EXPENSE_CATEGORIES.map((c) => [c, 0]),
      ) as Record<MoneyExpenseCategory, number>,
  );
  const [savingBudget, setSavingBudget] = useState(false);

  const [advice, setAdvice] = useState<{ summary: string; actions: string[] } | null>(
    null,
  );
  const [adviceBusy, setAdviceBusy] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [gmail, setGmail] = useState<GmailStatus | null>(null);
  const [gmailBusy, setGmailBusy] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);

  const categoryOptions = kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const resetForm = useCallback(() => {
    setEditId(null);
    setKind("expense");
    setAmountTk(0);
    setCategory("Food");
    setNote("");
    setDate(todayDate());
    setReceiptFile(null);
    setPasteText("");
    setReceiptConfidence(null);
    setSourceType(null);
  }, []);

  const load = useCallback(async () => {
    if (!hasApiBaseUrl() || !isAllowed) return;
    setLoading(true);
    setError(null);
    try {
      setMoneyEnabled(session?.features?.money ?? true);
      const data = await apiMoneySummary(person, month);
      setSummary(data);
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

  const loadGmail = useCallback(async () => {
    if (!hasApiBaseUrl() || !isAllowed) return;
    try {
      setGmail(await apiGmailStatus());
    } catch {
      setGmail(null);
    }
  }, [isAllowed]);

  useEffect(() => {
    if (!isAllowed) return;
    void loadGmail();
  }, [isAllowed, loadGmail]);

  useEffect(() => {
    const flag = searchParams.get("gmail");
    if (!flag) return;
    if (flag === "connected") {
      const email = searchParams.get("email");
      const msg = email
        ? `Gmail connected (${decodeURIComponent(email)}). Hit Sync bank mail.`
        : "Gmail connected. Hit Sync bank mail.";
      setGmailError(null);
      setOk(msg);
      void loadGmail();
    } else if (flag === "error") {
      const raw = searchParams.get("reason") || "unknown";
      let reason = raw;
      try {
        reason = decodeURIComponent(raw);
      } catch {
        /* keep raw */
      }
      const msg = `Gmail connect failed: ${reason}`;
      // Sticky on the Bank mail card (toast alone auto-hides too fast to read).
      setGmailError(msg);
      setError(msg);
    }
    router.replace("/money", { scroll: false });
  }, [loadGmail, router, searchParams]);

  async function connectGmail() {
    setGmailBusy(true);
    setGmailError(null);
    setError(null);
    try {
      const { url } = await apiGmailAuthUrl();
      window.location.href = url;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not start Gmail connect";
      setGmailError(msg);
      setError(msg);
      setGmailBusy(false);
    }
  }

  async function syncGmail() {
    setGmailBusy(true);
    setGmailError(null);
    setError(null);
    setOk(null);
    try {
      const res = await apiGmailSync();
      setOk(
        `Synced ${res.scanned} mails · added ${res.added}, skipped ${res.skipped}, unparsed ${res.unparsed}.`,
      );
      await Promise.all([load(), loadGmail()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gmail sync failed";
      setGmailError(msg);
      setError(msg);
    } finally {
      setGmailBusy(false);
    }
  }

  async function disconnectGmail() {
    setGmailBusy(true);
    setGmailError(null);
    setError(null);
    try {
      await apiGmailDisconnect();
      setOk("Gmail disconnected.");
      await loadGmail();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not disconnect Gmail";
      setGmailError(msg);
      setError(msg);
    } finally {
      setGmailBusy(false);
    }
  }

  const topCategories = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.byCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [summary]);

  function startEdit(tx: MoneyTransaction) {
    setEditId(tx.id);
    setKind(tx.kind);
    setAmountTk(tx.amountTk);
    setCategory(tx.category);
    setNote(tx.note || "");
    setDate(tx.date);
    setReceiptFile(null);
    setReceiptConfidence(null);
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
      const body = {
        person,
        kind,
        amountTk,
        category,
        note: note.trim() || null,
        date,
        receiptFileId,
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
            ? `Updated — salary counts in ${monthKeyLabel(ledgerMonth)}.`
            : "Transaction updated.",
        );
      } else {
        await apiMoneyCreateTransaction(body);
        setOk(
          ledgerMonth !== body.date.slice(0, 7)
            ? `Added — salary counts in ${monthKeyLabel(ledgerMonth)}.`
            : "Transaction added.",
        );
      }
      resetForm();
      if (ledgerMonth !== month) {
        setMonth(ledgerMonth); // useEffect reloads for the salary budget month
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
      setDate(d.date || todayDate());
      setNote(d.note || d.merchant || "");
      if (file) setReceiptFile(file);
      setReceiptConfidence(d.confidence);
      setSourceType(d.sourceType || null);
      setOk(
        `AI filled a ${d.kind} draft (${d.category}). Review and Add transaction.`,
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

  const hasTx = Boolean(summary?.recent?.length);
  const hasBudgets = Boolean(summary?.budgets?.length);
  const salaryBudgetMonth = budgetMonthKey({
    date,
    kind,
    category,
  });
  const salaryRollsNext =
    kind === "income" &&
    category.toLowerCase() === "salary" &&
    salaryBudgetMonth !== date.slice(0, 7);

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
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="animate-rise">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lavender">
          Money tracker
        </p>
        <h1 className="mt-1 font-display text-[1.85rem] text-ink sm:text-4xl">
          Income & Expense
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Quick BDT entry, categories, monthly total — kept off Today so your
          Frog stays clear.
        </p>
      </header>

      <Card className="animate-rise-delay">
        <div className="grid gap-3 sm:grid-cols-2">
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

      <Card className="animate-rise-delay scroll-mt-24 space-y-3 pb-2">
        <div>
          <p className="text-sm font-semibold text-ink">Bank mail (Gmail)</p>
          <p className="mt-1 text-xs text-ink-muted">
            Connect the inbox that has the{" "}
            <span className="font-medium text-ink">Money/Bank</span> label
            (BRAC alerts). Sync pulls new messages into this ledger once —
            duplicates stay out.
          </p>
        </div>
        {gmailError ? (
          <div className="rounded-xl border border-danger/20 bg-danger-soft/80 px-3 py-2 text-sm font-medium text-danger">
            <p className="whitespace-pre-wrap break-words">{gmailError}</p>
            <button
              type="button"
              className="mt-2 text-xs font-semibold underline"
              onClick={() => setGmailError(null)}
            >
              Dismiss
            </button>
          </div>
        ) : null}
        {gmail?.connected ? (
          <div className="space-y-2">
            <p className="text-sm text-ink">
              Connected as{" "}
              <span className="font-semibold">{gmail.email}</span>
              {gmail.lastSyncAt ? (
                <span className="text-ink-muted">
                  {" "}
                  · last sync{" "}
                  {new Date(gmail.lastSyncAt).toLocaleString("en-BD", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {typeof gmail.lastSyncAdded === "number"
                    ? ` (+${gmail.lastSyncAdded})`
                    : ""}
                </span>
              ) : null}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={gmailBusy}
                onClick={() => void syncGmail()}
              >
                {gmailBusy ? "Working…" : "Sync bank mail"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={gmailBusy}
                onClick={() => void disconnectGmail()}
              >
                Disconnect
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            className="relative z-10"
            disabled={gmailBusy}
            onClick={() => void connectGmail()}
          >
            {gmailBusy ? "Opening Google…" : "Connect Gmail"}
          </Button>
        )}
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
          <div className="flex justify-end">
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

          <section className="animate-rise-delay grid gap-3 sm:grid-cols-3">
            <MetricCard label="Income" value={money(summary?.totals.incomeTk ?? 0)} />
            <MetricCard label="Expense" value={money(summary?.totals.expenseTk ?? 0)} />
            <MetricCard
              label="Net"
              value={money(summary?.totals.netTk ?? 0)}
              positive={(summary?.totals.netTk ?? 0) >= 0}
            />
          </section>

          <Card className="animate-rise-delay-2 relative overflow-hidden">
            <div
              className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-lavender/10"
              aria-hidden
            />
            <div className="relative flex items-center justify-between text-sm">
              <p className="font-semibold text-ink">Safe to spend (budget left)</p>
              <p className="font-bold text-lavender-deep">
                {money(summary?.budgetLeftTk ?? 0)}
              </p>
            </div>
            <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-lavender-soft/65">
              <div
                className="h-full rounded-full bg-lavender transition-[width] duration-500"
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
            </p>
          </Card>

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
              {editId ? "Edit transaction" : "Review & save transaction"}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              After AI extract, check fields then save — or fill manually.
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
                  }}
                  className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                  disabled={!moneyEnabled}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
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
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                  disabled={!moneyEnabled}
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-ink">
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
              Note
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2.5"
                placeholder="Merchant, SMS ref, salary month…"
                disabled={!moneyEnabled}
              />
            </label>
            {receiptConfidence != null ? (
              <p className="mt-2 text-xs text-ink-muted">
                AI confidence: {Math.round(receiptConfidence * 100)}%
                {sourceType ? ` · detected as ${sourceType}` : ""}
              </p>
            ) : null}
            {salaryRollsNext ? (
              <p className="mt-2 rounded-xl bg-lavender-soft/60 px-3 py-2 text-xs font-medium text-lavender-deep">
                Salary on day 25–31 counts toward{" "}
                <span className="font-bold">{monthKeyLabel(salaryBudgetMonth)}</span>{" "}
                (credit date stays {date}). Expenses from this pay run against that
                month.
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

          <Card>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl text-ink">Category budgets</h2>
                {!hasBudgets ? (
                  <p className="mt-1 text-xs text-ink-muted">
                    Optional — set Food or Dating first to track safe-to-spend.
                  </p>
                ) : null}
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
                      setBudgetDraft((p) => ({ ...p, [c]: Number(e.target.value) || 0 }))
                    }
                    className="mt-1 block w-full rounded-xl border border-lavender-soft bg-white px-3 py-2"
                  />
                </label>
              ))}
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl text-ink">AI accountant</h2>
              <Button disabled={adviceBusy} onClick={() => void askAdvice()}>
                {adviceBusy ? "Thinking..." : "Get advice"}
              </Button>
            </div>
            {advice ? (
              <div className="mt-3 space-y-2">
                <p className="text-sm text-ink">{advice.summary}</p>
                <ul className="list-disc pl-5 text-sm text-ink-muted">
                  {advice.actions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">
                Ask for a month review and two action steps.
              </p>
            )}
          </Card>

          <Card>
            <h2 className="font-display text-xl text-ink">Top expense categories</h2>
            {topCategories.length ? (
              <div className="mt-3 space-y-2">
                {topCategories.map(([c, amt]) => (
                  <div key={c} className="flex items-center justify-between text-sm">
                    <span className="text-ink-muted">{c}</span>
                    <span className="font-semibold text-ink">{money(amt)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">No expense data yet this month.</p>
            )}
          </Card>

          <Card>
            <h2 className="font-display text-xl text-ink">Recent transactions</h2>
            {summary?.recent?.length ? (
              <ul className="mt-3 divide-y divide-lavender-soft/80 text-sm">
                {summary.recent.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {tx.kind === "income" ? "+" : "-"} {money(tx.amountTk)} · {tx.category}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {tx.date}
                        {tx.monthKey && tx.monthKey !== tx.date.slice(0, 7)
                          ? ` · budget ${tx.monthKey}`
                          : ""}
                        {tx.note ? ` · ${tx.note}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        className="!px-2 !py-1 text-xs"
                        onClick={() => startEdit(tx)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        className="!px-2 !py-1 text-xs text-danger"
                        onClick={() => void onDelete(tx.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">
                No transactions yet — use Smart import or Add above.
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
}: {
  label: string;
  value: string;
  positive?: boolean;
}) {
  return (
    <article className="rounded-[1.35rem] bg-card px-4 py-4 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p
        className={[
          "mt-1 font-display text-2xl tabular-nums",
          positive == null ? "text-ink" : positive ? "text-leaf" : "text-danger",
        ].join(" ")}
      >
        {value}
      </p>
    </article>
  );
}
