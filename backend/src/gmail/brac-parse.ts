/** Parse BRAC Bank alert emails into ledger rows. OTP / login noise is skipped. */

export type ParsedBankTx = {
  kind: "income" | "expense";
  amountTk: number;
  category: string;
  note: string;
  date: string; // YYYY-MM-DD
  merchant: string | null;
  /** Cash / unclear payee — user should rename later on Money. */
  needsReview: boolean;
  /** bank = A/C or debit; credit_card = BRAC credit card charge */
  ledger: "bank" | "credit_card";
  /** Account balance after this txn (from SMS “Balance TK …”). */
  balanceAfterTk?: number | null;
};

/**
 * Pull post-transaction bank balance from BRAC-style alerts.
 * Handles Western (1,567,057.09) and Indian (15,67,057.09) grouping.
 */
export function extractBalanceAfterTk(text: string): number | null {
  const t = normalizeMoneyText(text);
  // Amount token: digits with optional Indian/Western commas + decimals.
  const amt = "([0-9]{1,3}(?:,[0-9]{2,3})+(?:\\.[0-9]+)?|[0-9]+(?:\\.[0-9]+)?)";
  const patterns = [
    // Debit card SMS: "Balance TK 15,67,057.09"
    new RegExp(`\\bBalance\\s*(?:TK|Tk|BDT|৳)\\s*${amt}`, "i"),
    // Astha transfer: "Your BBL A/C balance is now Tk. 1,566,597.09"
    new RegExp(
      `(?:BBL\\s*A\\/C\\s+)?balance\\s+is\\s+now\\s*(?:TK|Tk|BDT|৳)\\.?\\s*${amt}`,
      "i",
    ),
    new RegExp(
      `(?:available|avail\\.?|avl\\.?|avbl\\.?)\\s*balance\\s*(?:is|:|-)?\\s*(?:TK|Tk|BDT|৳)?\\.?\\s*${amt}`,
      "i",
    ),
    new RegExp(
      `balance\\s*(?:after|is|:|-)?\\s*(?:TK|Tk|BDT|৳)\\.?\\s*${amt}`,
      "i",
    ),
    new RegExp(
      `(?:TK|Tk|BDT|৳)\\.?\\s*${amt}\\s*(?:available|remaining)?\\s*balance`,
      "i",
    ),
  ];
  for (const re of patterns) {
    const m = t.match(re);
    if (!m?.[1]) continue;
    const parsed = parseAmountToken(`TK${m[1]}`);
    if (parsed && parsed.currency === "TK") {
      return Math.round(parsed.amount);
    }
  }
  return null;
}

/** Recover balance from stored notes (legacy / pasted SMS). */
export function balanceFromNote(note?: string | null): number | null {
  if (!note) return null;
  return extractBalanceAfterTk(note);
}

function usdToTk(): number {
  const n = Number(process.env.GMAIL_USD_TO_TK || "122");
  return Number.isFinite(n) && n > 0 ? n : 122;
}

/** Normalize odd spaces / thousand-separators Gmail HTML leaves behind. */
function normalizeMoneyText(raw: string): string {
  return raw
    .replace(/[\u00A0\u202F\u2007\u2009]/g, " ")
    // Arabic / fullwidth / low-9 commas → ASCII
    .replace(/[\u066C\u201A\u060C\uFF0C]/g, ",")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#44;/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalize "9,958" / "9, 958" / "9 958" / "1.765,50" style tokens to a number. */
function parseAmountToken(raw: string): { amount: number; currency: "TK" | "USD" } | null {
  let cleaned = normalizeMoneyText(raw)
    .replace(/[^\d.,]/g, "")
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return null;

  // European-style 1.765,50 → 1765.50
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    // Strip thousand separators (comma or space-inserted comma already gone)
    cleaned = cleaned.replace(/,/g, "");
  }

  const m = cleaned.match(/^([0-9]+(?:\.[0-9]+)?)$/);
  if (!m) return null;
  const amount = Number(m[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const currency =
    /\$|USD/i.test(raw) || /^\s*\$/.test(raw) ? "USD" : "TK";
  return { amount, currency };
}

/** Grab amount right after a label; prefers thousand-grouped figures (9,958). */
function matchLabeledAmount(text: string, label: RegExp): string | null {
  const flags = label.flags.includes("i") ? "i" : "";
  // Prefer 1,234 / 9,958.13 style so we never stop at the first digit before a comma.
  const grouped = new RegExp(
    `${label.source}\\s*([0-9]{1,3}(?:[,\\s][0-9]{3})+(?:\\.[0-9]+)?)`,
    flags,
  );
  const plain = new RegExp(
    `${label.source}\\s*([0-9]+(?:\\.[0-9]+)?)`,
    flags,
  );
  const m = text.match(grouped) || text.match(plain);
  if (!m?.[1]) return null;
  return m[1].replace(/\s+/g, "").trim();
}

function toTk(parsed: { amount: number; currency: "TK" | "USD" }): number {
  if (parsed.currency === "USD") {
    return Math.max(1, Math.round(parsed.amount * usdToTk()));
  }
  return Math.round(parsed.amount);
}

function classifyExpense(merchant: string | null, text: string): {
  category: string;
  needsReview: boolean;
  label: string | null;
} {
  const m = `${merchant || ""} ${text}`.toLowerCase();

  if (/dps|fdr|fixed deposit|savings a\/c|to savings|deposit to.*saving/i.test(m)) {
    return { category: "Savings", needsReview: false, label: merchant };
  }
  if (/netflix|spotify|cursor|openai|aws|amazon web|subscription|pdfleader|adobe|notion|figma/i.test(m)) {
    return { category: "Subscriptions", needsReview: false, label: merchant };
  }
  if (/uber|pathao|bus|metro|ride|cnng|fuel|petrol/i.test(m)) {
    return { category: "Transport", needsReview: false, label: merchant };
  }
  if (
    /shwapno|swapno|agora|prince\s*bazar|princebazar|meena|chaldal|unimart|uni\s*mart|universal\s*mart|lavender|daily\s*bazar|mina\s*bazar|foodpanda|hungrynaki|pizza\s*hut|pizzahut|dessert\s*delight|burger\s*king|kfc|starbucks|restaurant|cafe|mart\b|bazar|kacha\s*bazar|nutrition|grocery/i.test(
      m,
    )
  ) {
    return { category: "Food", needsReview: false, label: merchant };
  }
  if (
    /medical|pharmacy|pharma|hospital|prescription|labaid|popular diagnostic|islami\s*pharma/i.test(
      m,
    )
  ) {
    return { category: "Health", needsReview: false, label: merchant };
  }
  if (/rent|house|apartment|landlord/i.test(m)) {
    return { category: "Housing", needsReview: false, label: merchant };
  }
  // Mobile top-up / Astha "Mobile Biller" / Bill Payment for Mob No
  if (
    /mobile\s*biller|bill\s*payment\s+for\s+mob|mob\s*no\s*:|mobile\s*recharge|prepaid\s*recharge|flexiload|skitto/i.test(
      m,
    )
  ) {
    const mob = m.match(/mob(?:ile)?\s*no\s*:?\s*([0-9*]+)/i)?.[1];
    return {
      category: "Personal",
      needsReview: false,
      label: mob ? `Mobile recharge (${mob})` : "Mobile recharge",
    };
  }
  if (/desco|wasa|titas|internet|gp |robi|banglalink|utility|electric|gas bill/i.test(m)) {
    return { category: "Utilities", needsReview: false, label: merchant };
  }
  if (
    /daraz|pickaboo|shopping|apparel|store|shajgoj|ajkerdeal|ryans|startech|best\s*buy|aci\s*logistics/i.test(
      m,
    )
  ) {
    return { category: "Shopping", needsReview: false, label: merchant };
  }
  if (/university|course|admission|coaching|book/i.test(m)) {
    return { category: "Education", needsReview: false, label: merchant };
  }
  // Cash ATM — label clearly; Personal (cash), not Housing
  if (/\batm\b|cash withdraw|withdrawn|other bank atm/i.test(m)) {
    return {
      category: "Personal",
      needsReview: false,
      label: "ATM cash withdrawal",
    };
  }
  if (/bkash.*add money|add money.*bkash/i.test(m)) {
    return {
      category: "Personal",
      needsReview: false,
      label: "bKash Add Money",
    };
  }
  if (/bkash|nagad|rocket|npsb|wallet/i.test(m)) {
    return {
      category: "Personal",
      needsReview: true,
      label: merchant || "Wallet / NPSB transfer",
    };
  }
  if (!merchant || /^[0-9*]+$/.test(merchant.trim())) {
    return { category: "Other", needsReview: true, label: merchant || "Unlabeled" };
  }
  return { category: "Other", needsReview: true, label: merchant };
}

function classifyIncome(text: string): { category: string; needsReview: boolean } {
  if (/salary|payroll|eft from|wages/i.test(text)) {
    return { category: "Salary", needsReview: false };
  }
  if (/freelance|upwork|fiverr|client/i.test(text)) {
    return { category: "Freelance", needsReview: false };
  }
  if (/gift|bonus/i.test(text)) {
    return { category: "Gift", needsReview: false };
  }
  if (/family|mother|father|bhai|apu/i.test(text)) {
    return { category: "Family", needsReview: false };
  }
  if (/dps|fdr|savings.*interest|interest credited/i.test(text)) {
    return { category: "Other", needsReview: false };
  }
  return { category: "Other", needsReview: true };
}

function extractDate(text: string, fallbackIso: string): string {
  const dmy = text.match(/\b(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})\b/);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const named = text.match(
    /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December),?\s*(\d{4})\b/i,
  );
  if (named) {
    const months: Record<string, string> = {
      january: "01",
      february: "02",
      march: "03",
      april: "04",
      may: "05",
      june: "06",
      july: "07",
      august: "08",
      september: "09",
      october: "10",
      november: "11",
      december: "12",
    };
    const mo = months[named[2].toLowerCase()];
    if (mo) {
      return `${named[3]}-${mo}-${String(Number(named[1])).padStart(2, "0")}`;
    }
  }
  return fallbackIso.slice(0, 10);
}

function shouldSkip(text: string): boolean {
  if (/one time password|\bOTP\b|verification code/i.test(text)) return true;
  if (/logged in to BRAC Bank/i.test(text)) return true;
  if (
    /beneficiary.*(deleted|added)/i.test(text) &&
    !/debited|credited|Tk|TK|\$/i.test(text)
  ) {
    return true;
  }
  return false;
}

function buildNote(
  parts: Array<string | null | undefined>,
  needsReview: boolean,
): string {
  const core = parts.filter(Boolean).join(" · ");
  return needsReview ? `Review · ${core}` : core;
}

/** Human-friendly merchant names from noisy BRAC alert text. */
export function prettyMerchant(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw
    .replace(/\s+/g, " ")
    .replace(/\s*\(JFP\)\s*/gi, " ")
    .replace(/\bLIMITED\b/gi, "")
    .replace(/\bLTD\.?\b/gi, "")
    .replace(/\bDHAKA\b/gi, "")
    .replace(/\bBD\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!s) return null;

  const rules: Array<{ re: RegExp; label: string }> = [
    { re: /universal\s*mart/i, label: "Universal Mart" },
    { re: /aci\s*logistics/i, label: "ACI Logistics" },
    { re: /best\s*buy/i, label: "Best Buy Gulshan" },
    { re: /dessert\s*delight/i, label: "Dessert Delight" },
    { re: /pizza\s*hut/i, label: "Pizza Hut" },
    { re: /islami\s*pharma/i, label: "Islami Pharma" },
    { re: /shajgoj/i, label: "Shajgoj" },
    { re: /united\s*khilk/i, label: "United Khilk" },
    { re: /foodpanda/i, label: "Foodpanda" },
    { re: /hungrynaki/i, label: "HungryNaki" },
    { re: /shwapno|swapno/i, label: "Shwapno" },
    { re: /\bagora\b/i, label: "Agora" },
    { re: /chaldal/i, label: "Chaldal" },
    { re: /meena\s*bazar/i, label: "Meena Bazar" },
    { re: /unimart|uni\s*mart/i, label: "Unimart" },
    { re: /daraz/i, label: "Daraz" },
    { re: /startech/i, label: "Star Tech" },
    { re: /ryans/i, label: "Ryans" },
  ];
  for (const r of rules) {
    if (r.re.test(s)) return r.label;
  }

  // Title-case leftover ALLCAPS merchant blobs
  if (s === s.toUpperCase() && /[A-Z]/.test(s)) {
    s = s
      .toLowerCase()
      .replace(/\b([a-z])/g, (c) => c.toUpperCase());
  }
  return s.slice(0, 64);
}

/** Stable id suffix so one Gmail reply with N charges becomes N ledger rows. */
export function txFingerprint(tx: Pick<ParsedBankTx, "date" | "amountTk" | "merchant">): string {
  const m = (tx.merchant || "x")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 24);
  return `${tx.date}-${tx.amountTk}-${m || "x"}`;
}

type CcCharge = {
  merchant: string | null;
  amountRaw: string;
  dateRaw: string | null;
};

/**
 * BRAC often replies in the same thread for same-day purchases, so one body
 * (or a reply that quotes earlier alerts) can contain many Merchant/Amount blocks.
 */
function extractCreditCardCharges(text: string): CcCharge[] {
  const charges: CcCharge[] = [];
  // Split on each Merchant Name so quoted thread replies still yield every charge.
  const parts = text.split(/(?=Merchant Name\s+)/i);
  for (const part of parts) {
    if (!/Merchant Name\s+/i.test(part) || !/Transacted Amount/i.test(part)) {
      continue;
    }
    const merchant =
      part
        .match(
          /Merchant Name\s+(.+?)(?:\s+Transacted Amount|\s+Transacted Currency|\s+Particulars|$)/i,
        )?.[1]
        ?.replace(/\s+/g, " ")
        .trim()
        .slice(0, 80) || null;
    const amountRaw =
      matchLabeledAmount(part, /Transacted Amount/i) ||
      // Fallback: first thousand-grouped number after the label
      part.match(
        /Transacted Amount[^0-9]{0,12}([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]+)?)/i,
      )?.[1] ||
      null;
    if (!amountRaw) continue;
    const dateRaw =
      part.match(
        /Transaction Date and Time\s+(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/i,
      )?.[1] || null;
    charges.push({
      merchant,
      amountRaw: amountRaw.replace(/\s+/g, "").trim(),
      dateRaw,
    });
  }
  // Dedup identical merchant+amount+date (quoted reply repeats)
  const seen = new Set<string>();
  const unique: CcCharge[] = [];
  for (const c of charges) {
    const key = `${c.merchant}|${c.amountRaw}|${c.dateRaw || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(c);
  }
  return unique;
}

function creditCardTxFromCharge(
  charge: CcCharge,
  fallbackIso: string,
  cardHint: string,
): ParsedBankTx | null {
  const parsedAmt = parseAmountToken(`TK${charge.amountRaw}`);
  if (!parsedAmt) return null;
  const amountTk = toTk(parsedAmt);
  const date = charge.dateRaw
    ? extractDate(charge.dateRaw, fallbackIso)
    : extractDate("", fallbackIso);
  const pretty = prettyMerchant(charge.merchant) || charge.merchant;
  const cls = classifyExpense(pretty, `${pretty || ""} ${charge.merchant || ""}`);
  const label = prettyMerchant(cls.label) || cls.label || pretty || "Card purchase";
  // Prefer rule category; if Other, keep needsReview so AI can refine
  return {
    kind: "expense",
    amountTk,
    category: cls.category,
    note: buildNote(
      [
        "BRAC credit card",
        label,
        `card ***${cardHint}`,
        `৳${amountTk.toLocaleString("en-BD")}`,
      ],
      cls.needsReview,
    ),
    date,
    merchant: label,
    needsReview: cls.needsReview,
    ledger: "credit_card",
  };
}

/**
 * Parse all money movements in one Gmail message.
 * Credit-card thread replies can yield multiple rows.
 */
/** Stamp SMS account balance onto the last bank row in a parse batch. */
function stampBankBalance(
  txs: ParsedBankTx[],
  balanceAfterTk: number | null,
): ParsedBankTx[] {
  if (balanceAfterTk == null || !txs.length) return txs;
  for (let i = txs.length - 1; i >= 0; i -= 1) {
    if (txs[i].ledger === "bank") {
      txs[i] = { ...txs[i], balanceAfterTk };
      break;
    }
  }
  return txs;
}

export function parseBracTransactions(opts: {
  subject: string;
  body: string;
  internalDateIso: string;
}): ParsedBankTx[] {
  const text = normalizeMoneyText(`${opts.subject}\n${opts.body}`);
  if (!text || shouldSkip(text)) return [];
  const date = extractDate(text, opts.internalDateIso);
  const out: ParsedBankTx[] = [];
  const balanceAfterTk = extractBalanceAfterTk(text);

  // Credit card bill payment from A/C → bank cash out (not card spend)
  if (/payment was made for your credit card|credit card.*debited|debited.*credit card|pay credit card bill/i.test(text)) {
    const rawAmt =
      matchLabeledAmount(text, /debited by\s*(?:TK|Tk|BDT)?/i) ||
      matchLabeledAmount(text, /(?:TK|Tk|BDT)/i);
    if (rawAmt) {
      const parsed = parseAmountToken(`TK${rawAmt}`);
      if (parsed) {
        out.push({
          kind: "expense",
          amountTk: toTk(parsed),
          category: "CreditCardPayment",
          note: buildNote(["BRAC credit card payment"], false),
          date,
          merchant: "Credit card payment",
          needsReview: false,
          ledger: "bank",
        });
        return stampBankBalance(out, balanceAfterTk);
      }
    }
  }

  // Astha wallet fund transfer (bKash / Rocket / Nagad) from BBL A/C
  if (
    /has been transferred from your\s+(?:BBL\s*)?A\/C|fund transfer success/i.test(
      text,
    ) ||
    (/transferred from your/i.test(text) &&
      /BKASH wallet|Rocket|Nagad/i.test(text))
  ) {
    const rawAmt =
      matchLabeledAmount(text, /(?:TK|Tk|BDT)\s*/i) ||
      text.match(/(?:TK|Tk|BDT)\s*([0-9,.]+)\s+has been transferred/i)?.[1] ||
      null;
    if (rawAmt) {
      const parsed = parseAmountToken(`TK${rawAmt}`);
      if (parsed) {
        const wallet =
          text.match(/BKASH wallet:\s*([0-9*]+)/i)?.[1] ||
          text.match(/Rocket(?:\s+Wallet)?(?:\s*No:?|\s*:)?\s*([0-9*]+)/i)?.[1] ||
          text.match(/Nagad(?:\s*No:?|\s*:)?\s*([0-9*]+)/i)?.[1] ||
          null;
        const isBkash = /BKASH/i.test(text);
        const isRocket = /Rocket/i.test(text);
        const isNagad = /Nagad/i.test(text);
        const label = isBkash
          ? wallet
            ? `bKash transfer (${wallet})`
            : "bKash transfer"
          : isRocket
            ? wallet
              ? `Rocket transfer (${wallet})`
              : "Rocket transfer"
            : isNagad
              ? wallet
                ? `Nagad transfer (${wallet})`
                : "Nagad transfer"
              : wallet
                ? `Wallet transfer (${wallet})`
                : "Wallet transfer";
        out.push({
          kind: "expense",
          amountTk: toTk(parsed),
          category: "Personal",
          note: buildNote(["BRAC Astha", label], false),
          date,
          merchant: label,
          needsReview: false,
          ledger: "bank",
        });
        return stampBankBalance(out, balanceAfterTk);
      }
    }
  }

  // Astha / BRAC "Mobile Biller" — prepaid recharge from bank A/C
  if (
    /mobile\s*biller|bill\s*payment\s+for\s+mob|mob\s*no\s*:/i.test(text) &&
    /debited/i.test(text)
  ) {
    const rawAmt =
      matchLabeledAmount(text, /debited by\s*(?:TK|Tk|BDT)?/i) ||
      matchLabeledAmount(text, /(?:TK|Tk|BDT)/i);
    if (rawAmt) {
      const parsed = parseAmountToken(`TK${rawAmt}`);
      if (parsed) {
        const mob =
          text.match(/mob(?:ile)?\s*no\s*:?\s*([0-9*]+)/i)?.[1] || null;
        const label = mob ? `Mobile recharge (${mob})` : "Mobile recharge";
        out.push({
          kind: "expense",
          amountTk: toTk(parsed),
          category: "Personal",
          note: buildNote(["BRAC bank", label], false),
          date,
          merchant: label,
          needsReview: false,
          ledger: "bank",
        });
        return stampBankBalance(out, balanceAfterTk);
      }
    }
  }

  // Credit card alerts — extract EVERY charge (thread replies quote earlier ones)
  const isCcAlert =
    /transaction alert for your brac bank credit card/i.test(text) ||
    (/transacted amount/i.test(text) &&
      /brac bank credit card|credit card/i.test(text) &&
      /(?:\*{2,}|\bending\s*)2713\b|card number/i.test(text));
  if (isCcAlert || (/transacted amount/i.test(text) && /credit card/i.test(text))) {
    const cardHint =
      text.match(/(?:\*{2,}|\bending\s*)(\d{4})\b/i)?.[1] || "2713";
    const charges = extractCreditCardCharges(text);
    for (const charge of charges) {
      const tx = creditCardTxFromCharge(charge, opts.internalDateIso, cardHint);
      if (tx) out.push(tx);
    }
    // Card alerts don't carry A/C balance — skip stamp.
    if (out.length) return out;
  }

  const single = parseBracEmailLegacyRest(text, date, opts.internalDateIso);
  return stampBankBalance(single ? [single] : [], balanceAfterTk);
}

/** @deprecated Prefer parseBracTransactions — kept for one-tx callers. */
export function parseBracEmail(opts: {
  subject: string;
  body: string;
  internalDateIso: string;
}): ParsedBankTx | null {
  return parseBracTransactions(opts)[0] || null;
}

/** Non-CC fallbacks (ATM, debit, salary, …) — at most one row. */
function parseBracEmailLegacyRest(
  text: string,
  date: string,
  _internalDateIso: string,
): ParsedBankTx | null {

  // TK / $ X transacted at MERCHANT
  const transacted = text.match(
    /(?:TK|Tk|BDT|\$|USD)\s*([0-9,.]+)\s+transacted at\s+(.+?)(?:\s+on\s+|\s+using|\s+Balance|$)/i,
  );
  if (transacted) {
    const cur = /\$|USD/i.test(transacted[0]) ? "USD" : "TK";
    const parsed = parseAmountToken(
      `${cur === "USD" ? "$" : "TK"}${transacted[1]}`,
    );
    if (parsed) {
      const merchant = transacted[2].trim().replace(/\s+/g, " ");
      const amountTk = toTk(parsed);
      const cls = classifyExpense(merchant, text);
      const onCreditCard =
        /credit card|4088-60|ending 2713|card ending 2713/i.test(text) &&
        !/debit card|#\*{0,3}5598|ending 5598/i.test(text);
      return {
        kind: "expense",
        amountTk,
        category: cls.category,
        note: buildNote(
          [
            onCreditCard ? "BRAC credit card" : "BRAC card",
            cls.label,
            parsed.currency === "USD" ? `USD ${parsed.amount}` : null,
          ],
          cls.needsReview,
        ),
        date,
        merchant: cls.label,
        needsReview: cls.needsReview,
        ledger: onCreditCard ? "credit_card" : "bank",
      };
    }
  }

  // ATM / cash withdrawn
  const withdrawn = text.match(/(?:TK|Tk|BDT)\s*([0-9,.]+)\s+withdrawn from/i);
  if (withdrawn) {
    const parsed = parseAmountToken(`TK${withdrawn[1]}`);
    if (parsed) {
      return {
        kind: "expense",
        amountTk: toTk(parsed),
        category: "Personal",
        note: buildNote(["ATM cash withdrawal"], false),
        date,
        merchant: "ATM cash withdrawal",
        needsReview: false,
        ledger: "bank",
      };
    }
  }

  // Subject/body: OTHER BANK ATM (common BRAC SMS)
  if (/\bother bank atm\b|\batm\b.*withdraw|cash withdraw/i.test(text)) {
    const amt =
      text.match(/(?:TK|Tk|BDT|৳)\s*([0-9,.]+)/i) ||
      text.match(/([0-9,.]+)\s*(?:TK|Tk|BDT)/i);
    if (amt?.[1]) {
      const parsed = parseAmountToken(`TK${amt[1]}`);
      if (parsed) {
        return {
          kind: "expense",
          amountTk: toTk(parsed),
          category: "Personal",
          note: buildNote(["ATM cash withdrawal"], false),
          date,
          merchant: "ATM cash withdrawal",
          needsReview: false,
          ledger: "bank",
        };
      }
    }
  }

  // Savings / DPS deposit style debit
  if (/debited/i.test(text) && /dps|fdr|savings/i.test(text)) {
    const amt = text.match(/(?:TK|Tk|BDT)\s*([0-9,.]+)|debited by\s*(?:TK|Tk|BDT)?\s*([0-9,.]+)/i);
    const raw = amt?.[1] || amt?.[2];
    if (raw) {
      const parsed = parseAmountToken(`TK${raw}`);
      if (parsed) {
        return {
          kind: "expense",
          amountTk: toTk(parsed),
          category: "Savings",
          note: buildNote(["Transfer to savings"], false),
          date,
          merchant: "Savings",
          needsReview: false,
          ledger: "bank",
        };
      }
    }
  }

  // credited to A/C
  const credited = text.match(/(?:TK|Tk|BDT)\s*([0-9,.]+)\s+credited to/i);
  if (credited) {
    const parsed = parseAmountToken(`TK${credited[1]}`);
    if (parsed) {
      const inc = classifyIncome(text);
      return {
        kind: "income",
        amountTk: toTk(parsed),
        category: inc.category,
        note: buildNote(
          [inc.category === "Salary" ? "Salary credit" : "BRAC credit / incoming"],
          inc.needsReview,
        ),
        date,
        merchant: null,
        needsReview: inc.needsReview,
        ledger: "bank",
      };
    }
  }

  // Account credited via EFT (salary pattern)
  if (/account credited|credited via|eft from/i.test(text)) {
    const amt = text.match(/(?:TK|Tk|BDT)\s*([0-9,.]+)/i);
    if (amt) {
      const parsed = parseAmountToken(`TK${amt[1]}`);
      if (parsed) {
        const inc = classifyIncome(text);
        return {
          kind: "income",
          amountTk: toTk(parsed),
          category: inc.category,
          note: buildNote(
            [inc.category === "Salary" ? "Salary / EFT" : "Incoming transfer"],
            inc.needsReview,
          ),
          date,
          merchant: null,
          needsReview: inc.needsReview,
          ledger: "bank",
        };
      }
    }
  }

  // debited by Tk X
  const debitedRaw = matchLabeledAmount(text, /debited by\s*(?:TK|Tk|BDT)?/i);
  if (debitedRaw) {
    const parsed = parseAmountToken(`TK${debitedRaw}`);
    if (parsed) {
      const dest =
        text.match(
          /(?:to|Rocket Wallet No:|BKASH wallet:|Card No:)\s*([A-Z0-9*]+)/i,
        )?.[1] || null;
      const cls = classifyExpense(dest, text);
      // Paying CC from A/C already handled above; remaining debits are bank cash
      const category =
        /credit card/i.test(text) && /pay|payment|bill/i.test(text)
          ? "CreditCardPayment"
          : cls.category;
      return {
        kind: "expense",
        amountTk: toTk(parsed),
        category,
        note: buildNote(
          [
            category === "CreditCardPayment"
              ? "BRAC credit card payment"
              : "BRAC debit",
            cls.label,
          ],
          category === "CreditCardPayment" ? false : cls.needsReview,
        ),
        date,
        merchant:
          category === "CreditCardPayment" ? "Credit card payment" : cls.label,
        needsReview: category === "CreditCardPayment" ? false : cls.needsReview,
        ledger: "bank",
      };
    }
  }

  // received Tk X
  const received = text.match(/received\s*(?:TK|Tk|BDT)?\s*([0-9,.]+)/i);
  if (received) {
    const parsed = parseAmountToken(`TK${received[1]}`);
    if (parsed) {
      const inc = classifyIncome(text);
      return {
        kind: "income",
        amountTk: toTk(parsed),
        category: inc.category,
        note: buildNote(["BRAC received"], inc.needsReview),
        date,
        merchant: null,
        needsReview: inc.needsReview,
        ledger: "bank",
      };
    }
  }

  return null;
}
