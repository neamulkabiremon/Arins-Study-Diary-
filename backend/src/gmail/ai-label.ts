/**
 * Cheap Haiku pass for unclear bank merchants (ATM, marts, short junk names).
 */
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import type { MoneyKind } from "../types.js";
import { learnMerchantLabel } from "../money-labels.js";
import type { MoneyPerson } from "../types.js";

const EXPENSE = [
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
  "CreditCardPayment",
] as const;

const INCOME = ["Salary", "Freelance", "Family", "Gift", "Other"] as const;

function modelId() {
  return (
    process.env.BEDROCK_MAIL_MODEL_ID ||
    process.env.BEDROCK_HAIKU_MODEL_ID ||
    "us.anthropic.claude-haiku-4-5-20251001-v1:0"
  );
}

export type AiLabelResult = {
  category: string;
  label: string;
  confidence: number;
};

export async function aiLabelTransaction(opts: {
  person: MoneyPerson;
  kind: MoneyKind;
  amountTk: number;
  merchant: string | null;
  note: string;
  subject?: string;
}): Promise<AiLabelResult | null> {
  const raw = `${opts.merchant || ""} ${opts.note} ${opts.subject || ""}`.trim();
  if (raw.length < 2) return null;

  const allowed = opts.kind === "income" ? INCOME : EXPENSE;
  const client = new BedrockRuntimeClient({
    region: process.env.AWS_REGION || "us-east-1",
  });

  const prompt = [
    "You label Bangladesh bank / card transactions for a household ledger.",
    "Return ONLY compact JSON: {\"category\":\"...\",\"label\":\"...\",\"confidence\":0.0-1.0}",
    `kind: ${opts.kind}`,
    `amountTk: ${opts.amountTk}`,
    `merchant_hint: ${opts.merchant || "(none)"}`,
    `text: ${raw.slice(0, 500)}`,
    `category must be one of: ${allowed.join(", ")}`,
    "Rules:",
    "- Shwapno, Agora, Universal Mart, Pizza Hut, Dessert Delight, grocery, restaurant, cafe → Food",
    "- Shajgoj, Best Buy, Daraz, Star Tech → Shopping",
    "- Islami Pharma / pharmacy / hospital → Health",
    "- ATM / cash withdrawal / OTHER BANK ATM → Personal, label like ATM cash withdrawal",
    "- Mobile Biller / Bill Payment for Mob No / prepaid recharge → Personal, label Mobile recharge (include last digits of number)",
    "- bKash/Nagad/Rocket top-up or wallet → Personal",
    "- Cursor, AWS, Netflix, Spotify, SaaS → Subscriptions",
    "- Uber/Pathao → Transport",
    "label = short clean brand name (max 48 chars), e.g. Shajgoj not SHAJGOJ (JFP) DHAKA. Never invent words like miler.",
  ].join("\n");

  try {
    const res = await client.send(
      new InvokeModelCommand({
        modelId: modelId(),
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 200,
          temperature: 0,
          messages: [{ role: "user", content: prompt }],
        }),
      }),
    );
    const body = JSON.parse(new TextDecoder().decode(res.body)) as {
      content?: Array<{ text?: string }>;
    };
    const text = body.content?.[0]?.text || "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as {
      category?: string;
      label?: string;
      confidence?: number;
    };
    const category = String(parsed.category || "").trim();
    if (!(allowed as readonly string[]).includes(category)) return null;
    const label = String(parsed.label || opts.merchant || opts.note)
      .trim()
      .slice(0, 64);
    const confidence = Number(parsed.confidence);
    const conf = Number.isFinite(confidence)
      ? Math.min(1, Math.max(0, confidence))
      : 0.6;

    if (conf >= 0.55 && label) {
      await learnMerchantLabel({
        person: opts.person,
        kind: opts.kind,
        category,
        label,
      });
    }

    return { category, label: label || opts.note, confidence: conf };
  } catch {
    return null;
  }
}

/** True when rules couldn't confidently name the spend. */
export function shouldAskAi(opts: {
  needsReview: boolean;
  category: string;
  label: string;
}): boolean {
  if (opts.needsReview) return true;
  if (opts.category === "Other") return true;
  const L = opts.label.trim();
  if (L.length <= 4) return true;
  if (/^mer$/i.test(L)) return true;
  if (/^[A-Z0-9*]+$/i.test(L) && L.length < 8) return true;
  return false;
}
