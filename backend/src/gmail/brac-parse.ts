/** Parse BRAC Bank alert emails into ledger rows. OTP / login noise is skipped. */

export type ParsedBankTx = {
  kind: "income" | "expense";
  amountTk: number;
  category: string;
  note: string;
  date: string; // YYYY-MM-DD
  merchant: string | null;
};

function usdToTk(): number {
  const n = Number(process.env.GMAIL_USD_TO_TK || "122");
  return Number.isFinite(n) && n > 0 ? n : 122;
}

function parseAmountToken(raw: string): { amount: number; currency: "TK" | "USD" } | null {
  const cleaned = raw.replace(/,/g, "").trim();
  const m = cleaned.match(/^(?:TK|Tk|BDT|USD|\$)?\s*([0-9]+(?:\.[0-9]+)?)$/i);
  if (!m) return null;
  const amount = Number(m[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const currency =
    /\$|USD/i.test(raw) || cleaned.startsWith("$") ? "USD" : "TK";
  return { amount, currency };
}

function toTk(parsed: { amount: number; currency: "TK" | "USD" }): number {
  if (parsed.currency === "USD") {
    return Math.max(1, Math.round(parsed.amount * usdToTk()));
  }
  return Math.round(parsed.amount);
}

function guessCategory(merchant: string | null, kind: "income" | "expense"): string {
  if (kind === "income") return "Other";
  const m = (merchant || "").toLowerCase();
  if (/netflix|spotify|cursor|openai|subscription|gpay|pago/i.test(m)) {
    return "Subscriptions";
  }
  if (/uber|pathao|atm|bus|metro/i.test(m)) return "Transport";
  if (/shwapno|food|restaurant|cafe|mart|nutrition|grocery/i.test(m)) {
    return "Food";
  }
  if (/bkash|nagad|rocket|npsb|transfer/i.test(m)) return "Personal";
  if (/medical|pharmacy|hospital|prescription/i.test(m)) return "Health";
  return "Other";
}

function extractDate(text: string, fallbackIso: string): string {
  // 02-12-26 or 02-12-2026
  const dmy = text.match(
    /\b(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})\b/,
  );
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  // 02 December,2026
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
  if (/beneficiary.*(deleted|added)/i.test(text) && !/debited|credited|Tk|TK|\$/i.test(text)) {
    return true;
  }
  return false;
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

  // Credit card "Transacted Amount 591"
  const ccAmt = text.match(/Transacted Amount\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (ccAmt && /credit card/i.test(text)) {
    const merchant =
      text.match(/Merchant Name\s+([A-Z0-9 &.'*\-]+?)(?:\s+Transacted|\s+Particulars|$)/i)?.[1]?.trim() ||
      null;
    const amountTk = Math.round(Number(ccAmt[1]));
    if (amountTk > 0) {
      return {
        kind: /payment was made for your credit card/i.test(text) ? "expense" : "expense",
        amountTk,
        category: guessCategory(merchant, "expense"),
        note: ["BRAC credit card", merchant, `৳${amountTk}`].filter(Boolean).join(" · "),
        date: extractDate(text, opts.internalDateIso),
        merchant,
      };
    }
  }

  // TK / $ X transacted at MERCHANT
  const transacted = text.match(
    /(?:TK|Tk|BDT|\$|USD)\s*([0-9,.]+)\s+transacted at\s+(.+?)(?:\s+on\s+|\s+using|\s+Balance|$)/i,
  );
  if (transacted) {
    const cur = /\$|USD/i.test(transacted[0]) ? "USD" : "TK";
    const parsed = parseAmountToken(`${cur === "USD" ? "$" : "TK"}${transacted[1]}`);
    if (parsed) {
      const merchant = transacted[2].trim().replace(/\s+/g, " ");
      const amountTk = toTk(parsed);
      const noteBits = [
        "BRAC card",
        merchant,
        parsed.currency === "USD" ? `USD ${parsed.amount}` : null,
      ].filter(Boolean);
      return {
        kind: "expense",
        amountTk,
        category: guessCategory(merchant, "expense"),
        note: noteBits.join(" · "),
        date: extractDate(text, opts.internalDateIso),
        merchant,
      };
    }
  }

  // withdrawn
  const withdrawn = text.match(
    /(?:TK|Tk|BDT)\s*([0-9,.]+)\s+withdrawn from/i,
  );
  if (withdrawn) {
    const parsed = parseAmountToken(`TK${withdrawn[1]}`);
    if (parsed) {
      const where =
        text.match(/from\s+([A-Z0-9 .*\-]+?)(?:\.|Balance|Call|$)/i)?.[1]?.trim() ||
        "ATM";
      return {
        kind: "expense",
        amountTk: toTk(parsed),
        category: "Personal",
        note: `BRAC withdrawal · ${where}`,
        date: extractDate(text, opts.internalDateIso),
        merchant: where,
      };
    }
  }

  // credited to A/C
  const credited = text.match(
    /(?:TK|Tk|BDT)\s*([0-9,.]+)\s+credited to/i,
  );
  if (credited) {
    const parsed = parseAmountToken(`TK${credited[1]}`);
    if (parsed) {
      return {
        kind: "income",
        amountTk: toTk(parsed),
        category: "Other",
        note: "BRAC credit / incoming",
        date: extractDate(text, opts.internalDateIso),
        merchant: null,
      };
    }
  }

  // debited by Tk X
  const debited = text.match(
    /debited by\s*(?:TK|Tk|BDT)?\s*([0-9,.]+)/i,
  );
  if (debited) {
    const parsed = parseAmountToken(`TK${debited[1]}`);
    if (parsed) {
      const dest =
        text.match(
          /(?:to|Rocket Wallet No:|BKASH wallet:|Card No:)\s*([A-Z0-9*]+)/i,
        )?.[1] || null;
      return {
        kind: "expense",
        amountTk: toTk(parsed),
        category: guessCategory(dest, "expense"),
        note: ["BRAC debit", dest].filter(Boolean).join(" · "),
        date: extractDate(text, opts.internalDateIso),
        merchant: dest,
      };
    }
  }

  // received Tk X
  const received = text.match(
    /received\s*(?:TK|Tk|BDT)?\s*([0-9,.]+)/i,
  );
  if (received) {
    const parsed = parseAmountToken(`TK${received[1]}`);
    if (parsed) {
      return {
        kind: "income",
        amountTk: toTk(parsed),
        category: "Other",
        note: "BRAC received",
        date: extractDate(text, opts.internalDateIso),
        merchant: null,
      };
    }
  }

  return null;
}
