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
};

function usdToTk(): number {
  const n = Number(process.env.GMAIL_USD_TO_TK || "122");
  return Number.isFinite(n) && n > 0 ? n : 122;
}

/** Normalize "9,958" / "9, 958" / "9 958" / "1.765,50" style tokens to a number. */
function parseAmountToken(raw: string): { amount: number; currency: "TK" | "USD" } | null {
  let cleaned = raw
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

/** Grab amount right after a label; allows spaces around thousand commas. */
function matchLabeledAmount(text: string, label: RegExp): string | null {
  const re = new RegExp(
    `${label.source}\\s*([0-9][0-9\\s,]*(?:\\.[0-9]+)?)`,
    label.flags.includes("i") ? "i" : "",
  );
  const m = text.match(re);
  if (!m?.[1]) return null;
  // Collapse "9, 958" / "9 958" → parseable token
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
    /shwapno|swapno|agora|prince\s*bazar|princebazar|meena|chaldal|unimart|uni\s*mart|universal\s*mart|lavender|daily\s*bazar|mina\s*bazar|foodpanda|hungrynaki|pizza\s*hut|pizzahut|dessert\s*delight|burger\s*king|kfc|starbucks|restaurant|cafe|mart\b|bazar|kacha\s*bazar|nutrition|grocery|best\s*buy/i.test(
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
    /daraz|pickaboo|shopping|apparel|store|shajgoj|ajkerdeal|ryans|startech/i.test(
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

/**
 * Best-effort BRAC parser. Returns null when the mail is not a money movement.
 */
export function parseBracEmail(opts: {
  subject: string;
  body: string;
  internalDateIso: string;
}): ParsedBankTx | null {
  const text = `${opts.subject}\n${opts.body}`.replace(/\s+/g, " ").trim();
  if (!text || shouldSkip(text)) return null;
  const date = extractDate(text, opts.internalDateIso);

  // Credit card bill payment from A/C → bank cash out (not card spend)
  if (/payment was made for your credit card|credit card.*debited|debited.*credit card|pay credit card bill/i.test(text)) {
    const rawAmt =
      matchLabeledAmount(text, /debited by\s*(?:TK|Tk|BDT)?/i) ||
      matchLabeledAmount(text, /(?:TK|Tk|BDT)/i);
    if (rawAmt) {
      const parsed = parseAmountToken(`TK${rawAmt}`);
      if (parsed) {
        return {
          kind: "expense",
          amountTk: toTk(parsed),
          category: "CreditCardPayment",
          note: buildNote(["BRAC credit card payment"], false),
          date,
          merchant: "Credit card payment",
          needsReview: false,
          ledger: "bank",
        };
      }
    }
  }

  // Astha / BRAC "Mobile Biller" — prepaid recharge from bank A/C (not a mystery merchant)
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
        return {
          kind: "expense",
          amountTk: toTk(parsed),
          category: "Personal",
          note: buildNote(["BRAC bank", label], false),
          date,
          merchant: label,
          needsReview: false,
          ledger: "bank",
        };
      }
    }
  }

  // Credit card "Transaction Alert" / Transacted Amount → credit_card ledger (***2713)
  const isCcAlert =
    /transaction alert for your brac bank credit card/i.test(text) ||
    (/transacted amount/i.test(text) &&
      /brac bank credit card|credit card/i.test(text) &&
      /(?:\*{2,}|\bending\s*)2713\b|card number/i.test(text));
  const ccAmtRaw = matchLabeledAmount(text, /Transacted Amount/i);
  if (ccAmtRaw && (isCcAlert || /credit card/i.test(text))) {
    const merchantRaw =
      text
        .match(
          /Merchant Name\s+(.+?)(?:\s+Transacted Amount|\s+Transacted Currency|\s+Particulars|$)/i,
        )?.[1]
        ?.trim()
        .replace(/\s+/g, " ") || null;
    // Drop trailing table junk if any leaked in
    const merchant =
      merchantRaw
        ?.replace(/\s+Transacted.*$/i, "")
        .replace(/\s{2,}.*$/, "")
        .trim()
        .slice(0, 80) || null;
    const parsedAmt = parseAmountToken(`TK${ccAmtRaw}`);
    if (parsedAmt) {
      const amountTk = toTk(parsedAmt);
      const cls = classifyExpense(merchant, text);
      const cardHint =
        text.match(/(?:\*{2,}|\bending\s*)(\d{4})\b/i)?.[1] || "2713";
      return {
        kind: "expense",
        amountTk,
        category: cls.category,
        note: buildNote(
          [
            "BRAC credit card",
            cls.label,
            `card ***${cardHint}`,
            `৳${amountTk.toLocaleString("en-BD")}`,
          ],
          cls.needsReview,
        ),
        date,
        merchant: cls.label,
        needsReview: cls.needsReview,
        ledger: "credit_card",
      };
    }
  }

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
