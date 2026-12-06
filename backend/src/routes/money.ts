import type { APIGatewayProxyEventV2 } from "aws-lambda";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { flagsFromUser } from "../feature-flags.js";
import {
  ObjectId,
  moneyBudgets,
  moneyMonthLimits,
  moneyTransactions,
  users,
} from "../mongo.js";
import {
  moneyAdviceBodySchema,
  moneyBudgetsSetSchema,
  moneyExtractBodySchema,
  moneyListQuerySchema,
  moneyMonthLimitSetSchema,
  moneySummaryQuerySchema,
  moneyTransactionCreateSchema,
  moneyTransactionUpdateSchema,
} from "../schema.js";
import { json, parseJsonBody } from "../http.js";
import { requireUser, type AuthUser } from "../auth.js";
import {
  CREDIT_CARD_LIMIT_TK,
  calendarMonthBounds,
  isCreditCardPayment,
  normalizeLedger,
  resolveLedger,
  type MoneyLedger,
} from "../money-ledger.js";
import {
  balanceFromNote,
  extractBalanceAfterTk,
} from "../gmail/brac-parse.js";
import { budgetMonthKey } from "../money-month.js";
import type {
  MoneyCategory,
  MoneyExpenseCategory,
  MoneyPerson,
} from "../types.js";

async function requireMoneyUser(event: APIGatewayProxyEventV2): Promise<AuthUser> {
  const user = await requireUser(event);
  const col = await users();
  const doc = await col.findOne({ _id: new ObjectId(user.id) });
  if (doc && !flagsFromUser(doc).money) {
    throw Object.assign(
      new Error("Money tracking is turned off for your account in Admin."),
      { statusCode: 403 },
    );
  }
  return user;
}

function assertPersonAccess(user: AuthUser, person: MoneyPerson) {
  if (user.role !== "emon" && person !== user.role) {
    throw Object.assign(
      new Error("You can only view your own money ledger."),
      { statusCode: 403 },
    );
  }
}

async function assertMoneyEnabled(person: MoneyPerson) {
  const col = await users();
  const doc = await col.findOne({ role: person });
  if (!doc) return;
  const flags = flagsFromUser(doc);
  if (!flags.money) {
    throw Object.assign(
      new Error(
        `Money tracking is turned off for ${person === "arin" ? "Arin" : "Emon"} in Admin.`,
      ),
      { statusCode: 403 },
    );
  }
}

const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

function modelId(): string {
  return (
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-sonnet-4-6"
  );
}

/** Cheaper model for month advice (text-only, high frequency). */
function adviceModelId(): string {
  return (
    process.env.BEDROCK_ADVICE_MODEL_ID ||
    process.env.BEDROCK_MAIL_MODEL_ID ||
    "us.anthropic.claude-haiku-4-5-20251001-v1:0"
  );
}

function getQuery(event: APIGatewayProxyEventV2): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(event.queryStringParameters || {})) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

function resolveTxBalanceAfter(tx: {
  balanceAfterTk?: number | null;
  note?: string | null;
}): number | null {
  if (
    typeof tx.balanceAfterTk === "number" &&
    Number.isFinite(tx.balanceAfterTk) &&
    tx.balanceAfterTk >= 0
  ) {
    return Math.round(tx.balanceAfterTk);
  }
  return balanceFromNote(tx.note);
}

/**
 * Current bank cash = latest SMS/statement balance, walked forward through
 * newer bank rows so the dashboard always reflects the latest activity.
 */
async function resolveCurrentBankBalance(person: MoneyPerson): Promise<{
  currentBalanceTk: number | null;
  balanceAsOf: string | null;
  balanceObservedTk: number | null;
}> {
  const txCol = await moneyTransactions();
  const recent = await txCol
    .find({
      person,
      hiddenDuplicate: { $ne: true },
      $or: [
        { ledger: "bank" },
        { ledger: null },
        { ledger: { $exists: false } },
      ],
    })
    .sort({ date: -1, createdAt: -1 })
    .limit(250)
    .project({
      amountTk: 1,
      kind: 1,
      date: 1,
      note: 1,
      ledger: 1,
      category: 1,
      balanceAfterTk: 1,
      createdAt: 1,
    })
    .toArray();

  const bankRows = recent.filter((t) => resolveLedger(t) !== "credit_card");
  if (!bankRows.length) {
    return {
      currentBalanceTk: null,
      balanceAsOf: null,
      balanceObservedTk: null,
    };
  }

  let anchorIdx = -1;
  let observed: number | null = null;
  for (let i = 0; i < bankRows.length; i += 1) {
    const bal = resolveTxBalanceAfter(bankRows[i]);
    if (bal != null) {
      anchorIdx = i;
      observed = bal;
      break;
    }
  }
  if (observed == null || anchorIdx < 0) {
    return {
      currentBalanceTk: null,
      balanceAsOf: String(bankRows[0].date),
      balanceObservedTk: null,
    };
  }

  let bal = observed;
  // Indices 0 .. anchorIdx-1 are newer than the anchored SMS balance.
  for (let i = anchorIdx - 1; i >= 0; i -= 1) {
    const t = bankRows[i];
    if (t.kind === "income") bal += Number(t.amountTk) || 0;
    else bal -= Number(t.amountTk) || 0;
  }

  return {
    currentBalanceTk: Math.round(bal),
    balanceAsOf: String(bankRows[0].date),
    balanceObservedTk: observed,
  };
}

function mapTx(tx: {
  _id?: ObjectId;
  person: string;
  kind: string;
  amountTk: number;
  category: string;
  note?: string | null;
  date: string;
  monthKey: string;
  ledger?: string | null;
  receiptFileId?: string | null;
  needsReview?: boolean;
  source?: string | null;
  balanceAfterTk?: number | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  const ledger = resolveLedger(tx);
  const balanceAfterTk = resolveTxBalanceAfter(tx);
  return {
    id: String(tx._id),
    person: tx.person,
    kind: tx.kind,
    amountTk: tx.amountTk,
    category: tx.category,
    note: tx.note ?? null,
    date: tx.date,
    monthKey: tx.monthKey,
    ledger,
    receiptFileId: tx.receiptFileId ?? null,
    needsReview: Boolean(tx.needsReview),
    source: tx.source ?? null,
    balanceAfterTk,
    createdBy: tx.createdBy,
    createdAt: tx.createdAt.toISOString(),
    updatedAt: tx.updatedAt.toISOString(),
  };
}

/** Remap day 28–31 txs into next monthKey (idempotent). */
async function remapLateMonthKeys(person: MoneyPerson, monthHint?: string) {
  const col = await moneyTransactions();
  const filter: Record<string, unknown> = { person };
  // Touch current + previous calendar month rows (late days may need to move).
  if (monthHint && /^\d{4}-\d{2}$/.test(monthHint)) {
    const y = Number(monthHint.slice(0, 4));
    const m = Number(monthHint.slice(5, 7));
    const prev =
      m === 1
        ? `${y - 1}-12`
        : `${y}-${String(m - 1).padStart(2, "0")}`;
    filter.$or = [
      { monthKey: monthHint },
      { monthKey: prev },
      { date: { $regex: `^(${monthHint}|${prev})-` } },
    ];
  }
  const rows = await col
    .find(filter)
    .project({ date: 1, kind: 1, category: 1, monthKey: 1 })
    .limit(500)
    .toArray();
  for (const tx of rows) {
    const correct = budgetMonthKey({
      date: tx.date,
      kind: tx.kind as "income" | "expense",
      category: String(tx.category),
    });
    if (tx.monthKey !== correct) {
      await col.updateOne(
        { _id: tx._id },
        { $set: { monthKey: correct, updatedAt: new Date() } },
      );
    }
  }
}

/**
 * Prefer manual/SMS rows: hide Gmail copies of the same spend so Recent
 * keeps the labeled manual entry and drops the duplicate plugin row.
 */
async function hideGmailDuplicatesOfManual(person: MoneyPerson, month: string) {
  const { merchantsSimilar } = await import("../money-labels.js");
  const col = await moneyTransactions();
  const rows = await col
    .find({
      person,
      monthKey: month,
      hiddenDuplicate: { $ne: true },
    })
    .project({
      amountTk: 1,
      note: 1,
      kind: 1,
      date: 1,
      source: 1,
    })
    .limit(200)
    .toArray();

  const manuals = rows.filter((r) => r.source !== "gmail");
  const gmails = rows.filter((r) => r.source === "gmail");
  if (!manuals.length || !gmails.length) return;

  for (const g of gmails) {
    for (const m of manuals) {
      if (g.kind !== m.kind) continue;
      const dayDiff = Math.abs(
        Date.parse(`${g.date}T12:00:00Z`) - Date.parse(`${m.date}T12:00:00Z`),
      );
      if (dayDiff > 36 * 60 * 60 * 1000) continue; // > ~1.5 days
      const delta = Math.abs(Number(g.amountTk) - Number(m.amountTk));
      const tol = Math.max(10, Math.round(Number(m.amountTk) * 0.06));
      if (delta > tol) continue;
      const sameName =
        delta <= 3 ||
        merchantsSimilar(String(g.note || ""), String(m.note || ""));
      if (!sameName) continue;
      await col.updateOne(
        { _id: g._id },
        {
          $set: {
            hiddenDuplicate: true,
            needsReview: false,
            updatedAt: new Date(),
          },
        },
      );
      break;
    }
  }
}

export async function handleMoneySummary(event: APIGatewayProxyEventV2) {
  const user = await requireMoneyUser(event);
  const query = moneySummaryQuerySchema.parse(getQuery(event));
  assertPersonAccess(user, query.person);
  await assertMoneyEnabled(query.person);
  const txCol = await moneyTransactions();
  const budgetCol = await moneyBudgets();
  const limitCol = await moneyMonthLimits();

  await remapLateMonthKeys(query.person, query.month);
  await hideGmailDuplicatesOfManual(query.person, query.month);

  // Bank / budgets use budget monthKey (day 28+ → next month).
  const budgetMonthTxs = await txCol
    .find({
      person: query.person,
      monthKey: query.month,
      hiddenDuplicate: { $ne: true },
    })
    .sort({ date: -1, createdAt: -1 })
    .toArray();

  // Credit card statement window = calendar 1st → last of selected month.
  const { start: calStart, end: calEnd } = calendarMonthBounds(query.month);
  const calendarTxs = await txCol
    .find({
      person: query.person,
      date: { $gte: calStart, $lte: calEnd },
      hiddenDuplicate: { $ne: true },
    })
    .sort({ date: -1, createdAt: -1 })
    .toArray();

  const budgets = await budgetCol
    .find({ person: query.person, monthKey: query.month })
    .toArray();
  const monthLimitDoc = await limitCol.findOne({
    person: query.person,
    monthKey: query.month,
  });
  let monthLimitTk = monthLimitDoc?.limitTk ?? 0;
  // Soft carry: if this month has no limit yet, suggest last month's ceiling.
  if (!monthLimitTk) {
    const prev = await limitCol
      .find({ person: query.person, monthKey: { $lt: query.month } })
      .sort({ monthKey: -1 })
      .limit(1)
      .toArray();
    if (prev[0]?.limitTk) monthLimitTk = prev[0].limitTk;
  }

  let income = 0;
  let bankExpense = 0;
  let lifestyleSpent = 0;
  const byCategory: Record<string, number> = {};
  for (const t of budgetMonthTxs) {
    const led = resolveLedger(t);
    if (t.kind === "income") {
      income += t.amountTk;
      continue;
    }
    // Card purchases are not bank cash out (bill payment is).
    if (led === "credit_card") continue;
    bankExpense += t.amountTk;
    if (!isCreditCardPayment(t)) {
      lifestyleSpent += t.amountTk;
      byCategory[t.category] = (byCategory[t.category] || 0) + t.amountTk;
    }
  }

  let cardExpense = 0;
  let cardPaidThisMonth = 0;
  const byCategoryCard: Record<string, number> = {};
  for (const t of calendarTxs) {
    if (t.kind !== "expense") continue;
    const led = resolveLedger(t);
    if (led === "credit_card") {
      cardExpense += t.amountTk;
      byCategoryCard[t.category] =
        (byCategoryCard[t.category] || 0) + t.amountTk;
    } else if (isCreditCardPayment(t)) {
      cardPaidThisMonth += t.amountTk;
    }
  }

  // Outstanding = all-time card charges − all-time bill payments (re-resolve ledger).
  const allRows = await txCol
    .find({
      person: query.person,
      kind: "expense",
      hiddenDuplicate: { $ne: true },
    })
    .project({ amountTk: 1, note: 1, category: 1, ledger: 1, kind: 1 })
    .limit(5000)
    .toArray();
  let lifetimeCharged = 0;
  let lifetimePaid = 0;
  for (const t of allRows) {
    if (resolveLedger(t) === "credit_card") lifetimeCharged += t.amountTk;
    else if (isCreditCardPayment(t)) lifetimePaid += t.amountTk;
  }
  const outstandingTk = Math.max(0, lifetimeCharged - lifetimePaid);
  const availableTk = Math.max(0, CREDIT_CARD_LIMIT_TK - outstandingTk);

  // Merge recent: budget-month bank rows + calendar-month card rows (dedupe by id).
  const recentMap = new Map<string, (typeof budgetMonthTxs)[number]>();
  for (const t of budgetMonthTxs) recentMap.set(String(t._id), t);
  for (const t of calendarTxs) {
    if (resolveLedger(t) === "credit_card") {
      recentMap.set(String(t._id), t);
    }
  }
  const txs = Array.from(recentMap.values()).sort((a, b) => {
    const d = String(b.date).localeCompare(String(a.date));
    if (d !== 0) return d;
    return (
      new Date(b.createdAt as Date).getTime() -
      new Date(a.createdAt as Date).getTime()
    );
  });

  const budgetMap = new Map<MoneyExpenseCategory, number>();
  for (const b of budgets) {
    if (b.category === "CreditCardPayment") continue;
    budgetMap.set(b.category, b.limitTk);
  }
  const budgetItems = Array.from(budgetMap.entries()).map(([category, limitTk]) => ({
    category,
    limitTk,
    spentTk: byCategory[category] || 0,
    leftTk: limitTk - (byCategory[category] || 0),
  }));
  const categoryBudgetTotal = budgetItems.reduce((n, b) => n + b.limitTk, 0);
  const categoryBudgetSpent = budgetItems.reduce((n, b) => n + b.spentTk, 0);
  // Prefer overall monthly limit for Safe to spend; fall back to category sum.
  const usingMonthLimit = monthLimitTk > 0;
  const budgetTotal = usingMonthLimit ? monthLimitTk : categoryBudgetTotal;
  const budgetSpent = usingMonthLimit ? lifestyleSpent : categoryBudgetSpent;
  const budgetLeft = budgetTotal - budgetSpent;

  const bankBalance = await resolveCurrentBankBalance(query.person);

  return json(
    200,
    {
      person: query.person,
      month: query.month,
      totals: {
        incomeTk: income,
        expenseTk: bankExpense,
        netTk: income - bankExpense,
      },
      currentBalanceTk: bankBalance.currentBalanceTk,
      balanceAsOf: bankBalance.balanceAsOf,
      balanceObservedTk: bankBalance.balanceObservedTk,
      creditCard: {
        limitTk: CREDIT_CARD_LIMIT_TK,
        chargedTk: cardExpense,
        paidTk: cardPaidThisMonth,
        outstandingTk,
        availableTk,
        byCategory: byCategoryCard,
      },
      byCategory,
      budgets: budgetItems,
      monthLimitTk,
      monthLimitSaved: Boolean(monthLimitDoc),
      monthSpentTk: lifestyleSpent,
      budgetTotalTk: budgetTotal,
      budgetSpentTk: budgetSpent,
      budgetLeftTk: budgetLeft,
      // Full month list so Plugin (Gmail) rows stay visible to edit/delete.
      recent: txs.slice(0, 80).map(mapTx),
    },
    event,
  );
}

export async function handleMoneyList(event: APIGatewayProxyEventV2) {
  const user = await requireMoneyUser(event);
  const query = moneyListQuerySchema.parse(getQuery(event));
  assertPersonAccess(user, query.person);
  await assertMoneyEnabled(query.person);
  const txCol = await moneyTransactions();
  const txs = await txCol
    .find({ person: query.person, monthKey: query.month })
    .sort({ date: -1, createdAt: -1 })
    .limit(300)
    .toArray();
  return json(
    200,
    {
      person: query.person,
      month: query.month,
      transactions: txs.map(mapTx),
    },
    event,
  );
}

export async function handleMoneyCreate(event: APIGatewayProxyEventV2) {
  const user = await requireMoneyUser(event);
  const body = moneyTransactionCreateSchema.parse(parseJsonBody(event));
  assertPersonAccess(user, body.person);
  await assertMoneyEnabled(body.person);
  const now = new Date();
  const note = body.note?.trim() || null;
  const ledger = normalizeLedger({
    kind: body.kind,
    category: body.category,
    note,
    ledger: body.ledger,
  });
  const balanceAfterTk =
    body.balanceAfterTk != null && Number.isFinite(body.balanceAfterTk)
      ? Math.round(body.balanceAfterTk)
      : balanceFromNote(note) ??
        (note ? extractBalanceAfterTk(note) : null);
  const tx = {
    person: body.person,
    kind: body.kind,
    amountTk: Math.round(body.amountTk),
    category: body.category,
    note,
    date: body.date,
    receiptFileId: body.receiptFileId ?? null,
    ledger,
    ...(balanceAfterTk != null ? { balanceAfterTk } : {}),
    monthKey: budgetMonthKey({
      date: body.date,
      kind: body.kind,
      category: body.category,
    }),
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  const col = await moneyTransactions();
  const r = await col.insertOne(tx);
  if (tx.note) {
    const { learnMerchantLabel } = await import("../money-labels.js");
    await learnMerchantLabel({
      person: body.person,
      kind: body.kind,
      category: String(body.category),
      label: tx.note,
    });
  }
  return json(200, { transaction: mapTx({ ...tx, _id: r.insertedId }) }, event);
}

export async function handleMoneyUpdate(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireMoneyUser(event);
  let _id: ObjectId;
  try {
    _id = new ObjectId(id);
  } catch {
    return json(400, { error: "Invalid transaction id." }, event);
  }
  const body = moneyTransactionUpdateSchema.parse(parseJsonBody(event));
  if (body.person) {
    assertPersonAccess(user, body.person);
    await assertMoneyEnabled(body.person);
  }
  const col = await moneyTransactions();
  const existing = await col.findOne({ _id });
  if (!existing) return json(404, { error: "Transaction not found." }, event);
  assertPersonAccess(user, existing.person);

  const set: Record<string, unknown> = {
    updatedAt: new Date(),
  };
  if (body.person) set.person = body.person;
  if (body.kind) set.kind = body.kind;
  if (body.amountTk != null) set.amountTk = Math.round(body.amountTk);
  if (body.category) set.category = body.category;
  if (body.note !== undefined) set.note = body.note?.trim() || null;
  if (body.receiptFileId !== undefined) {
    set.receiptFileId = body.receiptFileId || null;
  }

  const nextDate = body.date ?? existing.date;
  const nextKind = (body.kind ?? existing.kind) as "income" | "expense";
  const nextCategory = String(body.category ?? existing.category);
  const nextNote =
    body.note !== undefined
      ? body.note?.trim() || null
      : (existing.note as string | null | undefined);
  if (body.date) set.date = body.date;
  set.ledger = normalizeLedger({
    kind: nextKind,
    category: nextCategory,
    note: nextNote,
    ledger: body.ledger !== undefined ? body.ledger : existing.ledger,
  });
  set.monthKey = budgetMonthKey({
    date: nextDate,
    kind: nextKind,
    category: nextCategory,
  });
  // Editing category/note clears the accountant “Review” flag.
  if (body.category || body.note !== undefined) {
    set.needsReview = false;
    if (typeof set.note === "string" && set.note.startsWith("Review · ")) {
      set.note = set.note.replace(/^Review ·\s*/, "");
    }
  }

  await col.updateOne({ _id }, { $set: set });
  const updated = await col.findOne({ _id });
  if (!updated) return json(404, { error: "Transaction not found." }, event);
  await assertMoneyEnabled(updated.person);

  // Teach the Plugin accountant: next Shwapno/Cursor/… sync uses this label.
  if (body.category || body.note !== undefined) {
    const { learnMerchantLabel } = await import("../money-labels.js");
    await learnMerchantLabel({
      person: updated.person,
      kind: updated.kind,
      category: String(updated.category),
      label: updated.note,
    });
  }

  return json(200, { transaction: mapTx(updated) }, event);
}

export async function handleMoneyDelete(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  const user = await requireMoneyUser(event);
  let _id: ObjectId;
  try {
    _id = new ObjectId(id);
  } catch {
    return json(400, { error: "Invalid transaction id." }, event);
  }
  const col = await moneyTransactions();
  const existing = await col.findOne({ _id });
  if (existing) {
    assertPersonAccess(user, existing.person);
    await assertMoneyEnabled(existing.person);
  }
  const r = await col.deleteOne({ _id });
  if (!r.deletedCount) return json(404, { error: "Transaction not found." }, event);
  return json(200, { ok: true }, event);
}

export async function handleMoneyBudgetsSet(event: APIGatewayProxyEventV2) {
  const user = await requireMoneyUser(event);
  const body = moneyBudgetsSetSchema.parse(parseJsonBody(event));
  assertPersonAccess(user, body.person);
  await assertMoneyEnabled(body.person);
  const col = await moneyBudgets();
  const now = new Date();

  // Replace month budget set in one shot.
  await col.deleteMany({ person: body.person, monthKey: body.month });
  if (body.budgets.length) {
    await col.insertMany(
      body.budgets.map((b) => ({
        person: body.person,
        monthKey: body.month,
        category: b.category,
        limitTk: Math.round(b.limitTk),
        createdBy: user.id,
        createdAt: now,
        updatedAt: now,
      })),
    );
  }
  const rows = await col.find({ person: body.person, monthKey: body.month }).toArray();
  return json(
    200,
    {
      person: body.person,
      month: body.month,
      budgets: rows.map((b) => ({
        id: String(b._id),
        category: b.category,
        limitTk: b.limitTk,
      })),
    },
    event,
  );
}

export async function handleMoneyMonthLimitSet(event: APIGatewayProxyEventV2) {
  const user = await requireMoneyUser(event);
  const body = moneyMonthLimitSetSchema.parse(parseJsonBody(event));
  assertPersonAccess(user, body.person);
  await assertMoneyEnabled(body.person);
  const col = await moneyMonthLimits();
  const now = new Date();
  const limitTk = Math.round(body.limitTk);
  if (limitTk <= 0) {
    await col.deleteOne({ person: body.person, monthKey: body.month });
    return json(
      200,
      { person: body.person, month: body.month, limitTk: 0, cleared: true },
      event,
    );
  }
  await col.updateOne(
    { person: body.person, monthKey: body.month },
    {
      $set: {
        person: body.person,
        monthKey: body.month,
        limitTk,
        createdBy: user.id,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  return json(
    200,
    { person: body.person, month: body.month, limitTk, cleared: false },
    event,
  );
}

/** Back-compat alias for screenshot-only clients. */
export async function handleMoneyReceipt(event: APIGatewayProxyEventV2) {
  return handleMoneyExtract(event);
}

export async function handleMoneyExtract(event: APIGatewayProxyEventV2) {
  const user = await requireMoneyUser(event);
  const body = moneyExtractBodySchema.parse(parseJsonBody(event));
  assertPersonAccess(user, body.person);
  await assertMoneyEnabled(body.person);

  const hasImage = Boolean(body.data && body.data.length > 0);
  if (hasImage) {
    const bytes = Buffer.from(body.data!, "base64");
    if (bytes.length > MAX_RECEIPT_BYTES) {
      return json(400, { error: "File too large (max 8 MB)." }, event);
    }
  }

  const expenseCats =
    moneyBudgetsSetSchema.shape.budgets.element.shape.category.options.join(", ");
  const incomeCats = "Salary, Freelance, Family, Gift, Other";
  const pasted = (body.text || "").trim();

  const prompt = [
    "You are a Bangladesh (BDT/Tk) personal finance extractor.",
    "Input may be: shop receipt photo, bank/bKash/Nagad/Rocket SMS screenshot, transaction screenshot, salary slip, OR pasted SMS/message text.",
    "Decide if this is income (salary, received money, gift) or expense (purchase, transfer out, bill).",
    "For salary: set category to Salary and date to the bank credit day (YYYY-MM-DD). Budget month is decided by the app (any txn on day 28–31 counts toward next month).",
    "Return ONLY strict JSON (no markdown):",
    "{",
    '  "amountTk": number,',
    '  "merchant": string,',
    '  "kind": "expense" | "income",',
    `  "category": expense one of [${expenseCats}] OR income one of [${incomeCats}],`,
    '  "ledger": "bank" | "credit_card",',
    '  "date": "YYYY-MM-DD" or null,',
    '  "note": string,',
    '  "balanceAfterTk": number or null (account balance AFTER this txn if SMS shows Balance TK …),',
    '  "sourceType": "receipt" | "sms" | "bank" | "salary" | "transfer" | "other",',
    '  "confidence": number between 0 and 1',
    "}",
    "Rules:",
    "- Prefer the main paid/received amount (not fees alone unless fee is the only amount).",
    "- Salary / credited / received → income. Paid / purchase / debit → expense.",
    "- ledger bank = bank account / debit card (5598) / cash / wallet / paying credit card bill (category CreditCardPayment).",
    "- ledger credit_card = purchase charged to BRAC credit card (4088…2713), NOT debit card.",
    "- Paying credit card bill from bank A/C → expense, category CreditCardPayment, ledger bank.",
    "- If the SMS/screenshot shows post-transaction Balance TK / Available balance, put that number in balanceAfterTk.",
    "- Currency is BDT/Tk unless clearly another currency (then convert roughly to Tk if possible, else use printed number).",
    pasted ? `Pasted message text:\n${pasted}` : "No pasted text provided.",
    hasImage ? "An image is attached — read it carefully." : "No image attached — use pasted text only.",
  ].join("\n");

  try {
    const content: Array<Record<string, unknown>> = [
      { type: "text", text: prompt },
    ];
    if (hasImage && body.data) {
      const mime =
        typeof body.mimeType === "string" ? body.mimeType : "image/jpeg";
      content.push({
        type: "image",
        source: {
          type: "base64",
          media_type: mime,
          data: body.data,
        },
      });
    }

    const resp = await bedrockClient.send(
      new InvokeModelCommand({
        modelId: modelId(),
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 400,
          temperature: 0.1,
          messages: [{ role: "user", content }],
        }),
      }),
    );

    const raw = new TextDecoder().decode(resp.body);
    const parsed = JSON.parse(raw) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = parsed.content?.find((p) => p.type === "text")?.text || "{}";
    const candidate = JSON.parse(text.replace(/```json|```/g, "").trim()) as {
      amountTk?: number;
      merchant?: string;
      kind?: "income" | "expense";
      category?: MoneyCategory;
      ledger?: "bank" | "credit_card";
      date?: string | null;
      note?: string;
      balanceAfterTk?: number | null;
      sourceType?: string;
      confidence?: number;
    };

    const kind = candidate.kind === "income" ? "income" : "expense";
    const category =
      candidate.category ||
      (kind === "income" ? "Other" : ("Other" as MoneyCategory));
    const sourceType = candidate.sourceType || (hasImage ? "receipt" : "sms");
    const merchant = candidate.merchant?.trim() || "";
    const noteParts = [
      merchant,
      candidate.note?.trim() || "",
      sourceType !== "other" ? `[${sourceType}]` : "",
    ].filter(Boolean);
    const note = noteParts.join(" · ").slice(0, 500);
    const ledger = normalizeLedger({
      kind,
      category: String(category),
      note,
      ledger: candidate.ledger,
    });
    const fromPaste = pasted ? extractBalanceAfterTk(pasted) : null;
    const fromAi =
      typeof candidate.balanceAfterTk === "number" &&
      Number.isFinite(candidate.balanceAfterTk) &&
      candidate.balanceAfterTk >= 0
        ? Math.round(candidate.balanceAfterTk)
        : null;
    const balanceAfterTk =
      ledger === "credit_card" ? null : fromPaste ?? fromAi;

    return json(
      200,
      {
        draft: {
          person: body.person,
          amountTk: Math.max(0, Math.round(candidate.amountTk || 0)),
          merchant,
          kind,
          category,
          ledger,
          date:
            candidate.date && /^\d{4}-\d{2}-\d{2}$/.test(candidate.date)
              ? candidate.date
              : null,
          note,
          balanceAfterTk,
          sourceType,
          confidence:
            typeof candidate.confidence === "number"
              ? Math.max(0, Math.min(1, candidate.confidence))
              : 0.55,
        },
      },
      event,
    );
  } catch (err) {
    console.error("[money] extract failed", err);
    return json(
      500,
      {
        error:
          "Could not read that screenshot/message. Try a clearer photo or paste the SMS text.",
      },
      event,
    );
  }
}

function formatTk(n: number): string {
  return `৳${Math.round(n).toLocaleString("en-BD")}`;
}

type AdviceFacts = {
  person: MoneyPerson;
  month: string;
  currency: "BDT";
  dayOfMonth: number;
  daysInMonth: number;
  daysLeftInMonth: number;
  txCount: number;
  incomeTk: number;
  bankExpenseTk: number;
  lifestyleSpentTk: number;
  creditCardBillPaidTk: number;
  creditCardChargedTk: number;
  netBankTk: number;
  savingsRatePct: number | null;
  monthLimitTk: number;
  monthLimitUsedPct: number | null;
  projectedLifestyleSpendTk: number | null;
  projectedOverLimitTk: number | null;
  topBankExpenseCategories: Array<{
    category: string;
    spentTk: number;
    sharePct: number;
    budgetLimitTk: number | null;
    overBudgetTk: number;
  }>;
  budgetAlerts: Array<{
    category: string;
    spentTk: number;
    limitTk: number;
    overByTk: number;
  }>;
  needsReviewCount: number;
  topMerchants: Array<{ name: string; spentTk: number; count: number }>;
  creditCard: {
    chargedThisCalendarMonthTk: number;
    outstandingTk: number;
    availableTk: number;
    utilizationPct: number;
  };
};

function buildDeterministicAdvice(facts: AdviceFacts): {
  summary: string;
  actions: string[];
} {
  const actions: string[] = [];
  const bits: string[] = [];

  if (facts.txCount === 0) {
    return {
      summary:
        "No transactions logged for this month yet. I need income and expense entries before I can give a proper account review.",
      actions: [
        "Log this month’s salary/income first so the cashflow baseline is real.",
        "Add the last 7 days of bank spends (Food, Transport, Utilities) so category pressure shows up.",
        "Set a monthly spending ceiling before mid-month so you have a brake, not a post-mortem.",
      ],
    };
  }

  if (facts.incomeTk <= 0) {
    bits.push(
      `Spending is ${formatTk(facts.lifestyleSpentTk)} with no income logged — the books look incomplete.`,
    );
    actions.push(
      "Record salary/freelance income for this month so net cashflow is trustworthy.",
    );
  } else {
    const rate =
      facts.savingsRatePct == null
        ? "n/a"
        : `${facts.savingsRatePct.toFixed(0)}%`;
    bits.push(
      `Bank cashflow: income ${formatTk(facts.incomeTk)}, lifestyle out ${formatTk(facts.lifestyleSpentTk)}, net ${formatTk(facts.netBankTk)} (savings rate ${rate}).`,
    );
  }

  if (facts.monthLimitTk > 0 && facts.monthLimitUsedPct != null) {
    bits.push(
      `Monthly ceiling ${formatTk(facts.monthLimitTk)} is ${facts.monthLimitUsedPct.toFixed(0)}% used with ${facts.daysLeftInMonth} day(s) left.`,
    );
    if ((facts.projectedOverLimitTk || 0) > 0) {
      actions.push(
        `At the current pace you finish ~${formatTk(facts.projectedLifestyleSpendTk || 0)} — trim ~${formatTk(facts.projectedOverLimitTk || 0)} from lifestyle spend to stay under the ceiling.`,
      );
    } else if (facts.monthLimitUsedPct >= 85) {
      actions.push(
        `Freeze non-essential shopping/food delivery for ${facts.daysLeftInMonth} day(s); you are near the monthly ceiling.`,
      );
    }
  } else {
    actions.push(
      `Set a monthly spending ceiling (start around ${formatTk(Math.max(facts.lifestyleSpentTk * 1.1, facts.incomeTk * 0.7 || 30000))}) so “safe to spend” is a real number.`,
    );
  }

  const top = facts.topBankExpenseCategories[0];
  if (top) {
    bits.push(
      `Biggest pressure: ${top.category} at ${formatTk(top.spentTk)} (${top.sharePct}% of lifestyle spend).`,
    );
    if (top.overBudgetTk > 0) {
      actions.push(
        `${top.category} is over budget by ${formatTk(top.overBudgetTk)} — cut that category first this week.`,
      );
    } else {
      actions.push(
        `Cap ${top.category} at ${formatTk(Math.round(top.spentTk * 0.85))} for the rest of ${facts.month} (≈15% below current run-rate).`,
      );
    }
  }

  for (const alert of facts.budgetAlerts.slice(0, 2)) {
    const line = `${alert.category} over by ${formatTk(alert.overByTk)} (spent ${formatTk(alert.spentTk)} / limit ${formatTk(alert.limitTk)}).`;
    if (!actions.some((a) => a.includes(alert.category))) {
      actions.push(`Pause ${alert.category} until next month — ${line}`);
    }
  }

  if (facts.needsReviewCount > 0) {
    actions.push(
      `Clear ${facts.needsReviewCount} “Review” transaction(s) today so category reports stop lying.`,
    );
  }

  if (facts.creditCard.utilizationPct >= 40) {
    bits.push(
      `Credit card outstanding ${formatTk(facts.creditCard.outstandingTk)} (${facts.creditCard.utilizationPct.toFixed(0)}% of ${formatTk(CREDIT_CARD_LIMIT_TK)}).`,
    );
    actions.push(
      `Pay at least ${formatTk(Math.min(facts.creditCard.outstandingTk, Math.max(5000, facts.creditCard.outstandingTk * 0.2)))} toward the card bill from bank cash this week.`,
    );
  } else if (facts.creditCard.chargedThisCalendarMonthTk > 0) {
    bits.push(
      `Card charged ${formatTk(facts.creditCard.chargedThisCalendarMonthTk)} this calendar month; outstanding ${formatTk(facts.creditCard.outstandingTk)}.`,
    );
  }

  if (facts.topMerchants[0] && facts.topMerchants[0].spentTk >= 2000) {
    const m = facts.topMerchants[0];
    actions.push(
      `Watch merchant “${m.name}” — ${m.count} hit(s) totaling ${formatTk(m.spentTk)}; set a weekly max before it becomes habit.`,
    );
  }

  while (actions.length < 3) {
    actions.push(
      "Do a 10-minute Sunday review: tag every unclear note and move one non-essential spend to next month.",
    );
  }

  return {
    summary: bits.join(" "),
    actions: actions.slice(0, 3),
  };
}

export async function handleMoneyAdvice(event: APIGatewayProxyEventV2) {
  const user = await requireMoneyUser(event);
  const body = moneyAdviceBodySchema.parse(parseJsonBody(event));
  assertPersonAccess(user, body.person);
  await assertMoneyEnabled(body.person);
  const txCol = await moneyTransactions();
  const budgetCol = await moneyBudgets();
  const limitCol = await moneyMonthLimits();

  const txs = await txCol
    .find({
      person: body.person,
      monthKey: body.month,
      hiddenDuplicate: { $ne: true },
    })
    .sort({ date: -1, createdAt: -1 })
    .toArray();
  const budgets = await budgetCol
    .find({ person: body.person, monthKey: body.month })
    .toArray();
  const monthLimitDoc = await limitCol.findOne({
    person: body.person,
    monthKey: body.month,
  });
  let monthLimitTk = monthLimitDoc?.limitTk ?? 0;
  if (!monthLimitTk) {
    const prev = await limitCol
      .find({ person: body.person, monthKey: { $lt: body.month } })
      .sort({ monthKey: -1 })
      .limit(1)
      .toArray();
    if (prev[0]?.limitTk) monthLimitTk = prev[0].limitTk;
  }

  const { start: calStart, end: calEnd } = calendarMonthBounds(body.month);
  const calendarTxs = await txCol
    .find({
      person: body.person,
      date: { $gte: calStart, $lte: calEnd },
      hiddenDuplicate: { $ne: true },
    })
    .toArray();

  let income = 0;
  let bankExpense = 0;
  let lifestyleSpent = 0;
  let creditCardBillPaid = 0;
  const byCategory: Record<string, number> = {};
  const merchantSpend: Record<string, { spentTk: number; count: number }> = {};
  let needsReviewCount = 0;

  for (const t of txs) {
    if (t.needsReview || String(t.note || "").startsWith("Review ·")) {
      needsReviewCount += 1;
    }
    if (t.kind === "income") {
      income += t.amountTk;
      continue;
    }
    if (resolveLedger(t) === "credit_card") continue;
    bankExpense += t.amountTk;
    if (isCreditCardPayment(t)) {
      creditCardBillPaid += t.amountTk;
      continue;
    }
    lifestyleSpent += t.amountTk;
    byCategory[t.category] = (byCategory[t.category] || 0) + t.amountTk;
    const mName = String(t.note || t.category || "Unknown")
      .replace(/^Review\s*·\s*/i, "")
      .replace(/^Brac\s+(Card|Debit|Credit Card|Withdrawal)\s*·\s*/i, "")
      .trim()
      .slice(0, 48);
    if (mName) {
      const row = merchantSpend[mName] || { spentTk: 0, count: 0 };
      row.spentTk += t.amountTk;
      row.count += 1;
      merchantSpend[mName] = row;
    }
  }

  let cardExpense = 0;
  for (const t of calendarTxs) {
    if (t.kind !== "expense") continue;
    if (resolveLedger(t) === "credit_card") cardExpense += t.amountTk;
  }

  const allRows = await txCol
    .find({
      person: body.person,
      kind: "expense",
      hiddenDuplicate: { $ne: true },
    })
    .project({ amountTk: 1, note: 1, category: 1, ledger: 1, kind: 1 })
    .limit(5000)
    .toArray();
  let lifetimeCharged = 0;
  let lifetimePaid = 0;
  for (const t of allRows) {
    if (resolveLedger(t) === "credit_card") lifetimeCharged += t.amountTk;
    else if (isCreditCardPayment(t)) lifetimePaid += t.amountTk;
  }
  const outstandingTk = Math.max(0, lifetimeCharged - lifetimePaid);
  const availableTk = Math.max(0, CREDIT_CARD_LIMIT_TK - outstandingTk);
  const utilizationPct =
    CREDIT_CARD_LIMIT_TK > 0
      ? Math.min(100, (outstandingTk / CREDIT_CARD_LIMIT_TK) * 100)
      : 0;

  const budgetMap = new Map<string, number>();
  for (const b of budgets) {
    if (b.category === "CreditCardPayment") continue;
    budgetMap.set(b.category, b.limitTk);
  }

  const topBankExpenseCategories = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, spentTk]) => {
      const limitTk = budgetMap.get(category) ?? null;
      return {
        category,
        spentTk,
        sharePct:
          lifestyleSpent > 0
            ? Math.round((spentTk / lifestyleSpent) * 1000) / 10
            : 0,
        budgetLimitTk: limitTk,
        overBudgetTk:
          limitTk != null && spentTk > limitTk ? spentTk - limitTk : 0,
      };
    });

  const budgetAlerts = [...budgetMap.entries()]
    .map(([category, limitTk]) => {
      const spentTk = byCategory[category] || 0;
      return {
        category,
        spentTk,
        limitTk,
        overByTk: Math.max(0, spentTk - limitTk),
      };
    })
    .filter((b) => b.overByTk > 0)
    .sort((a, b) => b.overByTk - a.overByTk);

  const topMerchants = Object.entries(merchantSpend)
    .map(([name, v]) => ({ name, spentTk: v.spentTk, count: v.count }))
    .sort((a, b) => b.spentTk - a.spentTk)
    .slice(0, 5);

  const [, mm] = body.month.split("-").map(Number);
  const daysInMonth = new Date(Number(body.month.slice(0, 4)), mm, 0).getDate();
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const dayOfMonth =
    todayKey === body.month
      ? today.getDate()
      : todayKey > body.month
        ? daysInMonth
        : 1;
  const daysLeftInMonth = Math.max(0, daysInMonth - dayOfMonth);
  const projectedLifestyleSpendTk =
    dayOfMonth > 0
      ? Math.round((lifestyleSpent / dayOfMonth) * daysInMonth)
      : null;
  const projectedOverLimitTk =
    monthLimitTk > 0 && projectedLifestyleSpendTk != null
      ? Math.max(0, projectedLifestyleSpendTk - monthLimitTk)
      : null;
  const savingsRatePct =
    income > 0
      ? Math.round(((income - bankExpense) / income) * 1000) / 10
      : null;
  const monthLimitUsedPct =
    monthLimitTk > 0
      ? Math.round((lifestyleSpent / monthLimitTk) * 1000) / 10
      : null;

  const facts: AdviceFacts = {
    person: body.person,
    month: body.month,
    currency: "BDT",
    dayOfMonth,
    daysInMonth,
    daysLeftInMonth,
    txCount: txs.length,
    incomeTk: income,
    bankExpenseTk: bankExpense,
    lifestyleSpentTk: lifestyleSpent,
    creditCardBillPaidTk: creditCardBillPaid,
    creditCardChargedTk: cardExpense,
    netBankTk: income - bankExpense,
    savingsRatePct,
    monthLimitTk,
    monthLimitUsedPct,
    projectedLifestyleSpendTk,
    projectedOverLimitTk,
    topBankExpenseCategories,
    budgetAlerts,
    needsReviewCount,
    topMerchants,
    creditCard: {
      chargedThisCalendarMonthTk: cardExpense,
      outstandingTk,
      availableTk,
      utilizationPct: Math.round(utilizationPct * 10) / 10,
    },
  };

  const fallback = buildDeterministicAdvice(facts);

  const prompt = [
    "You are a licensed-style personal accountant advising a Bangladesh household that tracks money in BDT (৳).",
    "Tone: professional, calm, specific, and useful — like a real accountant in a 5-minute review meeting. No hype, no generic motivational fluff.",
    "Rules:",
    "- Bank/debit cash and credit-card charges are SEPARATE ledgers. Never mix them into one “spent” number.",
    "- Credit-card bill payments are bank outflows that reduce card debt — mention them correctly.",
    "- Use exact ৳ amounts from the data. Prefer concrete next steps with numbers and deadlines.",
    "- If income is missing, say the books are incomplete before judging savings.",
    "- If sparse data, say what to log next — do not invent fake categories or merchants.",
    "- Light Bangla words are OK (budget, bill, bazar) but keep the advice clear in English.",
    "Return ONLY strict JSON:",
    '{ "summary": "2-4 sentences: diagnosis of this month’s cash position + main risk", "actions": ["...", "...", "..."] }',
    "actions must be exactly 3 items, each one concrete action the user can do this week (with ৳ when relevant).",
    `Month ledger snapshot: ${JSON.stringify(facts)}`,
  ].join("\n");

  try {
    const resp = await bedrockClient.send(
      new InvokeModelCommand({
        modelId: adviceModelId(),
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 520,
          temperature: 0.25,
          messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
        }),
      }),
    );
    const raw = new TextDecoder().decode(resp.body);
    const parsed = JSON.parse(raw) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = parsed.content?.find((p) => p.type === "text")?.text || "{}";
    const advice = JSON.parse(text.replace(/```json|```/g, "").trim()) as {
      summary?: string;
      actions?: string[];
    };
    const actions =
      Array.isArray(advice.actions) && advice.actions.length >= 2
        ? advice.actions
            .map((a) => String(a).trim())
            .filter(Boolean)
            .slice(0, 3)
        : fallback.actions;
    while (actions.length < 3) {
      actions.push(fallback.actions[actions.length] || fallback.actions[0]);
    }
    return json(
      200,
      {
        summary: advice.summary?.trim() || fallback.summary,
        actions,
      },
      event,
    );
  } catch (err) {
    console.error("[money] advice failed", err);
    return json(200, fallback, event);
  }
}
