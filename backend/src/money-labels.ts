import { moneyLabelRules, moneyTransactions } from "./mongo.js";
import type { MoneyKind, MoneyLabelRuleDoc, MoneyPerson } from "./types.js";

export type { MoneyLabelRuleDoc };

const STOP = new Set([
  "the",
  "and",
  "for",
  "usd",
  "bdt",
  "tk",
  "brac",
  "card",
  "debit",
  "credit",
  "bank",
  "review",
  "sms",
  "using",
  "from",
  "with",
  "paid",
  "payment",
  "transacted",
  "amount",
  "balance",
  "remaining",
]);

/** Stable key for merchant learning (shwapno, agora, cursor…). */
export function merchantKey(raw: string | null | undefined): string {
  const cleaned = (raw || "")
    .toLowerCase()
    .replace(/^review\s*·\s*/i, "")
    .replace(/^brac\s+(card|debit|credit card|withdrawal)\s*·\s*/i, "")
    .replace(/\[sms\]/gi, " ")
    .replace(/usd\s*[\d.]+/gi, " ")
    .replace(/৳[\d,]+/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const parts = cleaned
    .split(/\s+/)
    .filter((p) => p.length >= 3 && !STOP.has(p) && !/^\d+$/.test(p));
  if (!parts.length) return "";
  // Prefer distinctive brand tokens first
  return parts.slice(0, 4).join(" ");
}

export function tokenizeMerchant(raw: string): Set<string> {
  const key = merchantKey(raw);
  return new Set(key ? key.split(/\s+/) : []);
}

export function merchantsSimilar(a: string, b: string): boolean {
  const ta = tokenizeMerchant(a);
  const tb = tokenizeMerchant(b);
  if (!ta.size || !tb.size) return false;
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit += 1;
  return hit >= 1 && hit / Math.min(ta.size, tb.size) >= 0.4;
}

/** Built-in grocery / mart brands → Food before user teaching. */
export function builtinCategory(
  kind: MoneyKind,
  merchant: string | null,
): string | null {
  const m = `${merchant || ""}`.toLowerCase();
  if (kind === "income") {
    if (/salary|payroll|eft/i.test(m)) return "Salary";
    if (/freelance|upwork|fiverr/i.test(m)) return "Freelance";
    if (/interest|govt interest/i.test(m)) return "Other";
    return null;
  }

  if (
    /shwapno|swapno|agora|prince\s*bazar|princebazar|meena|chaldal|unimart|uni\s*mart|universal\s*mart|lavender|daily\s*bazar|mina\s*bazar|foodpanda|hungrynaki|pizza\s*hut|pizzahut|dessert\s*delight|burger\s*king|kfc|starbucks|cafe|restaurant|grocery|nutrition|mart\b|bazar|kacha\s*bazar|swapno/i.test(
      m,
    )
  ) {
    return "Food";
  }
  if (
    /netflix|spotify|cursor|openai|aws|amazon\s*web|amazon web services|subscription|pdfleader|adobe|notion|figma|chatgpt|github/i.test(
      m,
    )
  ) {
    return "Subscriptions";
  }
  if (/uber|pathao|metro|bus\b|fuel|petrol|cnng/i.test(m)) return "Transport";
  if (/\batm\b|other bank atm|cash withdraw|withdrawn/i.test(m)) {
    return "Personal";
  }
  if (/bkash|nagad|rocket|npsb|wallet|add money/i.test(m)) return "Personal";
  if (/desco|wasa|titas|internet|utility|electric/i.test(m)) return "Utilities";
  if (/rent|housing|apartment/i.test(m)) return "Housing";
  if (
    /daraz|pickaboo|shopping|shajgoj|ajkerdeal|ryans|startech|best\s*buy|aci\s*logistics/i.test(
      m,
    )
  ) {
    return "Shopping";
  }
  if (/medical|pharmacy|pharma|hospital|labaid|islami\s*pharma/i.test(m)) {
    return "Health";
  }
  if (/dps|fdr|savings/i.test(m)) return "Savings";
  return null;
}

export async function learnMerchantLabel(opts: {
  person: MoneyPerson;
  kind: MoneyKind;
  category: string;
  label: string | null | undefined;
}): Promise<void> {
  const key = merchantKey(opts.label);
  if (!key || key.length < 3) return;
  const col = await moneyLabelRules();
  const now = new Date();
  await col.updateOne(
    { person: opts.person, kind: opts.kind, merchantKey: key },
    {
      $set: {
        category: opts.category,
        sampleLabel: (opts.label || "").trim().slice(0, 120),
        updatedAt: now,
      },
      $inc: { hitCount: 1 },
      $setOnInsert: {
        person: opts.person,
        kind: opts.kind,
        merchantKey: key,
        createdAt: now,
      },
    },
    { upsert: true },
  );
}

/**
 * Resolve category: user-taught rule → past edits → builtin marts → parser guess.
 */
export async function resolveLearnedCategory(opts: {
  person: MoneyPerson;
  kind: MoneyKind;
  merchant: string | null;
  note: string;
  fallback: string;
}): Promise<{ category: string; fromLearning: boolean }> {
  const label = opts.merchant || opts.note;
  const key = merchantKey(label);
  const builtin = builtinCategory(opts.kind, label);

  if (key) {
    const col = await moneyLabelRules();
    const exact = await col.findOne({
      person: opts.person,
      kind: opts.kind,
      merchantKey: key,
    });
    if (exact?.category) {
      return { category: exact.category, fromLearning: true };
    }

    // Partial: any taught rule whose key shares a strong token
    const rules = await col
      .find({ person: opts.person, kind: opts.kind })
      .limit(200)
      .toArray();
    for (const rule of rules) {
      if (merchantsSimilar(key, rule.merchantKey) || merchantsSimilar(label, rule.sampleLabel)) {
        return { category: rule.category, fromLearning: true };
      }
    }

    // Learn from prior ledger rows the user already corrected
    const txCol = await moneyTransactions();
    const prior = await txCol
      .find({
        person: opts.person,
        kind: opts.kind,
        needsReview: { $ne: true },
        note: { $exists: true, $ne: null },
      })
      .sort({ updatedAt: -1 })
      .limit(120)
      .project({ note: 1, category: 1 })
      .toArray();
    for (const row of prior) {
      if (!row.note) continue;
      if (merchantsSimilar(label, row.note)) {
        return { category: String(row.category), fromLearning: true };
      }
    }
  }

  if (builtin) return { category: builtin, fromLearning: false };
  return { category: opts.fallback, fromLearning: false };
}

