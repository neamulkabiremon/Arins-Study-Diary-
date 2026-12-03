/**
 * Budget month for a transaction.
 * Any bank day on the 28th–31st belongs to the *next* calendar month
 * (late pay / late spend → next month’s books). `date` stays the real day.
 */
export function budgetMonthKey(opts: {
  date: string;
  kind: "income" | "expense";
  category: string;
}): string {
  const calendar = opts.date.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(calendar)) return calendar;

  const day = Number(opts.date.slice(8, 10));
  if (!Number.isFinite(day) || day < 28) return calendar;

  const year = Number(calendar.slice(0, 4));
  const month = Number(calendar.slice(5, 7));
  if (month === 12) return `${year + 1}-01`;
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** Human month label e.g. "December 2026". */
export function monthKeyLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  const name = new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return name;
}
