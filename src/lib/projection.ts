import { round2, type BudgetGroupKey } from "./categories";
import { dueDates, type RecurringCharge } from "./recurring";

/** Where a month's spending is heading. Pure and client-safe. */

export type UpcomingItem = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  name: string;
  amount: number;
  source: "bill" | "planned";
  /** The user's top-level category, which is what the dashboard charts show. */
  categoryId: string | null;
  group: BudgetGroupKey;
};

export type ProjectionMonth = {
  /** YYYY-MM */
  month: string;
  /** Running total for each day so far. Empty for a month that hasn't begun. */
  actual: number[];
  /** Bills and plans from today on. */
  upcoming: UpcomingItem[];
  budget: number;
  /** Spent and budgeted outside Savings, which "free to spend" is about. */
  flexible: { spent: number; budget: number };
};

export type ProjectionPoint = {
  day: number;
  actual?: number;
  /** Spending so far, then bills and everyday spending. */
  expected?: number;
  /** The same with the user's plans added. */
  withPlans?: number;
};

export const daysInMonth = (month: string): number =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

export function nextMonth(month: string): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 7);
}

const monthEnd = (month: string) => `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;

/** Every time each charge falls due in a month, from today on. */
export function billsDue(
  charges: RecurringCharge[],
  month: string,
  todayIso: string
): { charge: RecurringCharge; date: string }[] {
  const from = todayIso > `${month}-01` ? todayIso : `${month}-01`;
  return charges.flatMap((charge) =>
    dueDates(charge, todayIso, monthEnd(month))
      .filter((date) => date >= from)
      .map((date) => ({ charge, date }))
  );
}

/** Running total for each day from the 1st to today. */
export function runningTotal(
  entries: { date: string; amount: number }[],
  month: string,
  todayIso: string
): number[] {
  if (todayIso.slice(0, 7) !== month) return [];
  const days = Array<number>(Number(todayIso.slice(8))).fill(0);
  for (const e of entries) {
    // Anything dated later this month has already been charged, so it counts now
    if (e.date.startsWith(month)) days[Math.min(Number(e.date.slice(8)), days.length) - 1] += e.amount;
  }
  let sum = 0;
  return days.map((d) => round2((sum += d)));
}

/**
 * What a day of ordinary spending costs, over the last 90 days of history. A
 * refund from a store that bills regularly belongs to the bill, so it's left out
 * too, or it would make everyday spending look cheaper than it is.
 */
export function everydayPerDay(
  entries: { id: string; date: string; amount: number; isRefund: boolean; merchantKey: string }[],
  charges: Pick<RecurringCharge, "store" | "transactionIds">[],
  todayIso: string
): number {
  const billed = new Set(charges.flatMap((c) => c.transactionIds));
  const stores = new Set(charges.map((c) => c.store));
  const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
  const today = dayNumber(todayIso);
  const age = (e: { date: string }) => today - dayNumber(e.date);
  const past = entries.filter((e) => age(e) >= 0);
  if (past.length === 0) return 0;
  const days = Math.min(90, Math.max(...past.map(age)) + 1);
  const total = past
    .filter((e) => age(e) < days && !billed.has(e.id) && !(e.isRefund && stores.has(e.merchantKey)))
    .reduce((sum, e) => sum + e.amount, 0);
  return Math.max(round2(total / days), 0);
}

export function projectMonth(m: ProjectionMonth, everyday: number): ProjectionPoint[] {
  const today = m.actual.length;
  const start = today > 0 ? m.actual[today - 1] : 0;
  const due = (day: number, source: UpcomingItem["source"]) =>
    m.upcoming
      .filter((u) => u.source === source && Number(u.date.slice(8)) <= day)
      .reduce((sum, u) => sum + u.amount, 0);
  const hasPlans = m.upcoming.some((u) => u.source === "planned");

  return Array.from({ length: daysInMonth(m.month) }, (_, i) => {
    const day = i + 1;
    const point: ProjectionPoint = { day };
    if (day <= today) point.actual = m.actual[i];
    // Meets the actual line at today, so the two read as one
    if (day === today) {
      point.expected = start;
      if (hasPlans) point.withPlans = start;
    }
    if (day > today) {
      point.expected = round2(start + everyday * (day - today) + due(day, "bill"));
      if (hasPlans) point.withPlans = round2(point.expected + due(day, "planned"));
    }
    return point;
  });
}

/** Everything the month should come to, plans included. */
export const monthOutcome = (m: ProjectionMonth, everyday: number): number =>
  round2(
    (m.actual.at(-1) ?? 0) +
      everyday * (daysInMonth(m.month) - m.actual.length) +
      m.upcoming.reduce((sum, u) => sum + u.amount, 0)
  );

/** Left of the Needs and Wants budgets once bills and plans are paid. */
export const freeToSpend = (m: ProjectionMonth): number =>
  round2(
    m.flexible.budget -
      m.flexible.spent -
      m.upcoming.filter((u) => u.group !== "SAVINGS").reduce((sum, u) => sum + u.amount, 0)
  );
