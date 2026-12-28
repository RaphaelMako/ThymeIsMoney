/**
 * Every money and date string in the app is built here.
 *
 * Two rules live in this file and nowhere else:
 *
 * 1. **Currency.** Plaid returns an `isoCurrencyCode` per account and per
 *    transaction, and Thyme stores both. Display, however, is one currency at
 *    a time — `DISPLAY_CURRENCY` decides which. Use `moneyIn()` where a real
 *    per-row code is available.
 * 2. **Dates are `@db.Date`.** Formatting without `timeZone: "UTC"` renders
 *    them a day early for anyone west of Greenwich, so every helper here pins
 *    UTC and callers never pass their own options.
 */

export const LOCALE = "en-US";

/** The currency every figure is rendered in until multi-currency display exists. */
export const DISPLAY_CURRENCY = "USD";

/** Standard money: two decimal places. Matches `currency.format(x)` everywhere. */
export const currency = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: DISPLAY_CURRENCY,
});

/** Money without cents, for axis ticks and projections where cents are noise. */
export const currency0 = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: DISPLAY_CURRENCY,
  maximumFractionDigits: 0,
});

const byCode = new Map<string, Intl.NumberFormat>();

/**
 * Format in a row's own currency, for the places that genuinely have one —
 * an account balance, a single transaction. Falls back to the display
 * currency when Plaid didn't supply a code.
 */
export function moneyIn(code: string | null | undefined, amount: number): string {
  const iso = code ?? DISPLAY_CURRENCY;
  let formatter = byCode.get(iso);
  if (!formatter) {
    formatter = new Intl.NumberFormat(LOCALE, { style: "currency", currency: iso });
    byCode.set(iso, formatter);
  }
  return formatter.format(amount);
}

/* ------------------------------------------------------------------ Dates */

const utc = (value: Date | string): Date =>
  typeof value === "string" ? new Date(`${value}T00:00:00Z`) : value;

/** "January 5, 2026" — transaction rows and anywhere a full date is read. */
export function longDate(value: Date | string): string {
  return utc(value).toLocaleDateString(LOCALE, {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Jan 5" — dense chart axes and tooltips. */
export function dayLabel(value: Date | string): string {
  return utc(value).toLocaleDateString(LOCALE, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** "05/01/2026" — day-first, for tight transaction lists. */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** "January 2026" — month page headings and the past-months grid. */
export function monthLabel(monthKey: string): string {
  return new Date(`${monthKey}-01T00:00:00Z`).toLocaleDateString(LOCALE, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Jan 26" — heatmap columns and visualizer ticks. */
export function monthLabelShort(monthKey: string): string {
  return new Date(`${monthKey}-01T00:00:00Z`).toLocaleDateString(LOCALE, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

/** A real moment, not a `@db.Date`: shown in the machine's own time zone. */
export function dateTime(at: Date): string {
  return at.toLocaleString(LOCALE, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
