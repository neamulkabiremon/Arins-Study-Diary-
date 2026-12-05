/** Bank cash vs BRAC credit card (limit 10 lakh). */

export type MoneyLedger = "bank" | "credit_card";

/** BRAC credit card limit (Tk). */
export const CREDIT_CARD_LIMIT_TK = 1_000_000;

/** Debit / ATM card — never counts toward credit-card outstanding. */
const DEBIT_CARD_RE = /ending\s*5598|card ending 5598|#?\*{2,}5598|5598\b/i;

/** Credit product markers (BRAC Visa/MC ending 2713). */
const CREDIT_PRODUCT_RE =
  /4088-60|ending\s*2713|card ending 2713|#?\*{2,}2713|card \*{2,}2713|brac bank credit card|brac credit card/i;

export function isCreditCardPayment(tx: {
  category?: string | null;
  note?: string | null;
}): boolean {
  if (tx.category === "CreditCardPayment") return true;
  const n = tx.note || "";
  return /pay(?:ing)?\s+credit\s*card(?:\s+bill)?|credit\s*card\s+(?:bill|payment)|payment was made for your credit card|credit card payment/i.test(
    n,
  );
}

/**
 * Decide bank vs credit card.
 * Debit 5598 and bill payments always bank. Credit 2713 / Transacted Amount
 * on credit card → credit_card. Explicit ledger wins only when notes don't
 * contradict (so old bad tags get corrected when reading).
 */
export function resolveLedger(tx: {
  ledger?: string | null;
  note?: string | null;
  category?: string | null;
  kind?: string | null;
}): MoneyLedger {
  if (tx.kind === "income") return "bank";
  if (isCreditCardPayment(tx)) return "bank";

  const n = `${tx.note || ""} ${tx.category || ""}`;

  // Debit card spends are bank cash, even if someone tagged credit_card.
  if (DEBIT_CARD_RE.test(n) && !CREDIT_PRODUCT_RE.test(n)) {
    return "bank";
  }

  // Clear credit-card product charge
  if (CREDIT_PRODUCT_RE.test(n)) {
    return "credit_card";
  }
  if (
    /transacted amount/i.test(n) &&
    /credit card/i.test(n) &&
    !/payment was made|pay credit card/i.test(n)
  ) {
    return "credit_card";
  }

  if (tx.ledger === "credit_card") return "credit_card";
  if (tx.ledger === "bank") return "bank";
  return "bank";
}

/** Inclusive calendar dates for YYYY-MM (1st → last day). */
export function calendarMonthBounds(month: string): {
  start: string;
  end: string;
} {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return { start: `${month}-01`, end: `${month}-31` };
  }
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: `${month}-01`,
    end: `${month}-${String(last).padStart(2, "0")}`,
  };
}

/** Normalize create/update/sync ledger using rules + explicit field. */
export function normalizeLedger(opts: {
  kind: string;
  category: string;
  note?: string | null;
  ledger?: string | null;
}): MoneyLedger {
  if (opts.kind === "income") return "bank";
  if (opts.category === "CreditCardPayment" || isCreditCardPayment(opts)) {
    return "bank";
  }
  return resolveLedger({
    kind: opts.kind,
    category: opts.category,
    note: opts.note,
    ledger: opts.ledger,
  });
}
