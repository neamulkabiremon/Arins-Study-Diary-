import type { APIGatewayProxyEventV2 } from "aws-lambda";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { ObjectId, moneyBudgets, moneyTransactions } from "../mongo.js";
import {
  moneyAdviceBodySchema,
  moneyBudgetsSetSchema,
  moneyListQuerySchema,
  moneySummaryQuerySchema,
  moneyTransactionCreateSchema,
  moneyTransactionUpdateSchema,
  uploadBodySchema,
} from "../schema.js";
import { json, parseJsonBody } from "../http.js";
import { requireRole } from "../auth.js";
import type { MoneyCategory, MoneyExpenseCategory } from "../types.js";

const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

function modelId(): string {
  return (
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-sonnet-4-5-20250929-v1:0"
  );
}

function getQuery(event: APIGatewayProxyEventV2): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(event.queryStringParameters || {})) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

function monthKey(date: string): string {
  return date.slice(0, 7);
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
  receiptFileId?: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: String(tx._id),
    person: tx.person,
    kind: tx.kind,
    amountTk: tx.amountTk,
    category: tx.category,
    note: tx.note ?? null,
    date: tx.date,
    monthKey: tx.monthKey,
    receiptFileId: tx.receiptFileId ?? null,
    createdBy: tx.createdBy,
    createdAt: tx.createdAt.toISOString(),
    updatedAt: tx.updatedAt.toISOString(),
  };
}

export async function handleMoneySummary(event: APIGatewayProxyEventV2) {
  await requireRole(event, "emon");
  const query = moneySummaryQuerySchema.parse(getQuery(event));
  const txCol = await moneyTransactions();
  const budgetCol = await moneyBudgets();

  const txs = await txCol
    .find({ person: query.person, monthKey: query.month })
    .sort({ date: -1, createdAt: -1 })
    .toArray();
  const budgets = await budgetCol
    .find({ person: query.person, monthKey: query.month })
    .toArray();

  let income = 0;
  let expense = 0;
  const byCategory: Record<string, number> = {};
  for (const t of txs) {
    if (t.kind === "income") income += t.amountTk;
    else expense += t.amountTk;
    if (t.kind === "expense") {
      byCategory[t.category] = (byCategory[t.category] || 0) + t.amountTk;
    }
  }

  const budgetMap = new Map<MoneyExpenseCategory, number>();
  for (const b of budgets) budgetMap.set(b.category, b.limitTk);
  const budgetItems = Array.from(budgetMap.entries()).map(([category, limitTk]) => ({
    category,
    limitTk,
    spentTk: byCategory[category] || 0,
    leftTk: limitTk - (byCategory[category] || 0),
  }));
  const budgetTotal = budgetItems.reduce((n, b) => n + b.limitTk, 0);
  const budgetSpent = budgetItems.reduce((n, b) => n + b.spentTk, 0);

  return json(
    200,
    {
      person: query.person,
      month: query.month,
      totals: {
        incomeTk: income,
        expenseTk: expense,
        netTk: income - expense,
      },
      byCategory,
      budgets: budgetItems,
      budgetTotalTk: budgetTotal,
      budgetSpentTk: budgetSpent,
      budgetLeftTk: budgetTotal - budgetSpent,
      recent: txs.slice(0, 12).map(mapTx),
    },
    event,
  );
}

export async function handleMoneyList(event: APIGatewayProxyEventV2) {
  await requireRole(event, "emon");
  const query = moneyListQuerySchema.parse(getQuery(event));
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
  const user = await requireRole(event, "emon");
  const body = moneyTransactionCreateSchema.parse(parseJsonBody(event));
  const now = new Date();
  const tx = {
    ...body,
    amountTk: Math.round(body.amountTk),
    note: body.note?.trim() || null,
    monthKey: monthKey(body.date),
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  const col = await moneyTransactions();
  const r = await col.insertOne(tx);
  return json(200, { transaction: mapTx({ ...tx, _id: r.insertedId }) }, event);
}

export async function handleMoneyUpdate(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  await requireRole(event, "emon");
  let _id: ObjectId;
  try {
    _id = new ObjectId(id);
  } catch {
    return json(400, { error: "Invalid transaction id." }, event);
  }
  const body = moneyTransactionUpdateSchema.parse(parseJsonBody(event));
  const set: Record<string, unknown> = {
    updatedAt: new Date(),
  };
  if (body.person) set.person = body.person;
  if (body.kind) set.kind = body.kind;
  if (body.amountTk != null) set.amountTk = Math.round(body.amountTk);
  if (body.category) set.category = body.category;
  if (body.note !== undefined) set.note = body.note?.trim() || null;
  if (body.date) {
    set.date = body.date;
    set.monthKey = monthKey(body.date);
  }
  if (body.receiptFileId !== undefined) {
    set.receiptFileId = body.receiptFileId || null;
  }

  const col = await moneyTransactions();
  await col.updateOne({ _id }, { $set: set });
  const updated = await col.findOne({ _id });
  if (!updated) return json(404, { error: "Transaction not found." }, event);
  return json(200, { transaction: mapTx(updated) }, event);
}

export async function handleMoneyDelete(
  event: APIGatewayProxyEventV2,
  id: string,
) {
  await requireRole(event, "emon");
  let _id: ObjectId;
  try {
    _id = new ObjectId(id);
  } catch {
    return json(400, { error: "Invalid transaction id." }, event);
  }
  const col = await moneyTransactions();
  const r = await col.deleteOne({ _id });
  if (!r.deletedCount) return json(404, { error: "Transaction not found." }, event);
  return json(200, { ok: true }, event);
}

export async function handleMoneyBudgetsSet(event: APIGatewayProxyEventV2) {
  const user = await requireRole(event, "emon");
  const body = moneyBudgetsSetSchema.parse(parseJsonBody(event));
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

export async function handleMoneyReceipt(event: APIGatewayProxyEventV2) {
  await requireRole(event, "emon");
  const body = uploadBodySchema
    .extend({
      person: moneySummaryQuerySchema.shape.person,
    })
    .parse(parseJsonBody(event));
  const bytes = Buffer.from(body.data, "base64");
  if (bytes.length > MAX_RECEIPT_BYTES) {
    return json(400, { error: "File too large (max 8 MB)." }, event);
  }

  const expenseCats = moneyBudgetsSetSchema.shape.budgets.element.shape.category.options.join(
    ", ",
  );
  const incomeCats = "Salary, Freelance, Family, Gift, Other";
  const prompt = [
    "Read this receipt image and return only strict JSON.",
    "If uncertain, make best guess and set confidence lower.",
    "Currency is BDT/Tk unless clearly another currency.",
    "JSON schema:",
    "{",
    '  "amountTk": number,',
    '  "merchant": string,',
    '  "kind": "expense" | "income",',
    `  "category": one of expense [${expenseCats}] or income [${incomeCats}],`,
    '  "date": "YYYY-MM-DD" or null,',
    '  "note": string,',
    '  "confidence": number between 0 and 1',
    "}",
  ].join("\n");

  try {
    const resp = await bedrockClient.send(
      new InvokeModelCommand({
        modelId: modelId(),
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 350,
          temperature: 0.1,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: body.mimeType,
                    data: body.data,
                  },
                },
              ],
            },
          ],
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
      date?: string | null;
      note?: string;
      confidence?: number;
    };

    const kind = candidate.kind === "income" ? "income" : "expense";
    const category =
      candidate.category ||
      (kind === "income" ? "Other" : ("Other" as MoneyCategory));

    return json(
      200,
      {
        draft: {
          person: body.person,
          amountTk: Math.max(0, Math.round(candidate.amountTk || 0)),
          merchant: candidate.merchant?.trim() || "",
          kind,
          category,
          date:
            candidate.date && /^\d{4}-\d{2}-\d{2}$/.test(candidate.date)
              ? candidate.date
              : null,
          note: candidate.note?.trim() || "",
          confidence:
            typeof candidate.confidence === "number"
              ? Math.max(0, Math.min(1, candidate.confidence))
              : 0.55,
        },
      },
      event,
    );
  } catch (err) {
    console.error("[money] receipt parse failed", err);
    return json(500, { error: "Could not read this receipt. Try a clearer photo." }, event);
  }
}

export async function handleMoneyAdvice(event: APIGatewayProxyEventV2) {
  await requireRole(event, "emon");
  const body = moneyAdviceBodySchema.parse(parseJsonBody(event));
  const txCol = await moneyTransactions();
  const budgetCol = await moneyBudgets();
  const txs = await txCol
    .find({ person: body.person, monthKey: body.month })
    .sort({ date: -1, createdAt: -1 })
    .toArray();
  const budgets = await budgetCol.find({ person: body.person, monthKey: body.month }).toArray();

  let income = 0;
  let expense = 0;
  const byCategory: Record<string, number> = {};
  for (const t of txs) {
    if (t.kind === "income") income += t.amountTk;
    else expense += t.amountTk;
    if (t.kind === "expense") byCategory[t.category] = (byCategory[t.category] || 0) + t.amountTk;
  }

  const facts = {
    person: body.person,
    month: body.month,
    txCount: txs.length,
    incomeTk: income,
    expenseTk: expense,
    netTk: income - expense,
    topExpenseCategories: Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5),
    budgets: budgets.map((b) => ({ category: b.category, limitTk: b.limitTk })),
  };

  const prompt = [
    "You are a practical personal accountant coach for Bangladesh context.",
    "Write concise advice in simple English with light Bangla words allowed.",
    "Return strict JSON with keys: summary, actions.",
    "actions must be an array of exactly 2 short action strings.",
    `Data: ${JSON.stringify(facts)}`,
  ].join("\n");

  try {
    const resp = await bedrockClient.send(
      new InvokeModelCommand({
        modelId: modelId(),
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 260,
          temperature: 0.3,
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
    return json(
      200,
      {
        summary:
          advice.summary?.trim() ||
          "Track daily and keep categories tidy for better monthly decisions.",
        actions:
          Array.isArray(advice.actions) && advice.actions.length >= 2
            ? advice.actions.slice(0, 2)
            : [
                "Set budget limits for your top spending categories.",
                "Review the last 7 days and cut one non-essential spend this week.",
              ],
      },
      event,
    );
  } catch (err) {
    console.error("[money] advice failed", err);
    return json(
      200,
      {
        summary:
          "Your spending is tracked well. Keep logging daily to stay financially sharp.",
        actions: [
          "Set one spending cap for the highest category this month.",
          "Do a weekly 10-minute review and tag every uncategorized transaction.",
        ],
      },
      event,
    );
  }
}
