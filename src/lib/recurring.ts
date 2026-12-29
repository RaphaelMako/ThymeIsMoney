import { round2 } from "./categories";

/** Charges that repeat, worked out from past transactions. Pure and client-safe. */

export type Cadence = "weekly" | "biweekly" | "monthly" | "quarterly" | "yearly";
export type RecurringKind = "bill" | "subscription" | "transfer" | "other";

export type RecurringCharge = {
  /** Stays the same between visits, so the user's choice to hide it sticks. */
  key: string;
  /** The merchant key of the store that charges it. */
  store: string;
  name: string;
  kind: RecurringKind;
  cadence: Cadence;
  /** What the next charge should be. */
  amount: number;
  /** True for bills like electricity, where the amount is only an estimate. */
  varies: boolean;
  /** The amount spread over a month, for adding different cadences together. */
  monthlyAmount: number;
  lastDate: string;
  nextDate: string;
  /** Hasn't charged when it should have, so it has probably been cancelled. */
  ended: boolean;
  /** The latest change to a fixed price, if it was in the last six months. */
  priceChange: { from: number; to: number; date: string } | null;
  /** The newest charge, for looking up its category. */
  latestId: string;
  transactionIds: string[];
  count: number;
};

export type RecurringInput = {
  id: string;
  merchantKey: string;
  name: string;
  /** YYYY-MM-DD */
  date: string;
  /** The full price charged, before refunds or repayments. */
  gross: number;
  /** Plaid's detailed category. */
  detail: string | null;
};

const CADENCES: Record<
  Cadence,
  { days: number; slack: number; min: number; perMonth: number; grace: number }
> = {
  weekly: { days: 7, slack: 1, min: 5, perMonth: 52 / 12, grace: 4 },
  biweekly: { days: 14, slack: 2, min: 4, perMonth: 26 / 12, grace: 6 },
  monthly: { days: 30.4, slack: 5, min: 3, perMonth: 1, grace: 12 },
  quarterly: { days: 91, slack: 10, min: 3, perMonth: 1 / 3, grace: 21 },
  yearly: { days: 365, slack: 15, min: 2, perMonth: 1 / 12, grace: 30 },
};
/** Share of the gaps between charges that must fit the cadence. */
const REGULAR = 0.75;
const PRICE_CHANGE_DAYS = 183;
/** Places people go out of habit. A regular visit to one is never a bill. */
const HABITS = /^(FOOD_AND_DRINK|TRANSPORTATION_(GAS|TAXIS|PARKING))/;

const toDays = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const toIso = (days: number) => new Date(days * 86_400_000).toISOString().slice(0, 10);
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const samePrice = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01 * a, 0.01);

/** The date `count` calendar months on, held to the length of that month. */
function addMonths(iso: string, count: number, day = Number(iso.slice(8))): string {
  const first = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`);
  first.setUTCMonth(first.getUTCMonth() + count);
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return first.toISOString().slice(0, 10);
}

export function kindOf(detail: string | null): RecurringKind {
  const d = detail ?? "";
  if (d.startsWith("TRANSFER_OUT")) return "transfer";
  if (/^(RENT_AND_UTILITIES|LOAN_PAYMENTS)|INSURANCE|TAX_PAYMENT|CHILDCARE|TUITION|EDUCATION/.test(d)) {
    return "bill";
  }
  if (/^ENTERTAINMENT_(TV|MUSIC|STREAMING|VIDEO_GAMES)|GYMS_AND_FITNESS/.test(d)) return "subscription";
  return "other";
}

/** One charge in nearly every calendar month, even if the day moves around. */
function oncePerMonth(dates: string[]): boolean {
  const counts = new Map<string, number>();
  for (const d of dates) counts.set(d.slice(0, 7), (counts.get(d.slice(0, 7)) ?? 0) + 1);
  if (counts.size < 4) return false;
  const [first, last] = [dates[0], dates[dates.length - 1]];
  const span =
    (Number(last.slice(0, 4)) - Number(first.slice(0, 4))) * 12 +
    Number(last.slice(5, 7)) -
    Number(first.slice(5, 7)) +
    1;
  return [...counts.values()].filter((n) => n === 1).length / span >= 0.85;
}

function findCadence(dates: string[]): Cadence | null {
  const gaps = dates.slice(1).map((d, i) => toDays(d) - toDays(dates[i]));
  if (gaps.length === 0) return null;
  for (const cadence of Object.keys(CADENCES) as Cadence[]) {
    const { days, slack, min } = CADENCES[cadence];
    if (dates.length < min) continue;
    if (gaps.filter((g) => Math.abs(g - days) <= slack).length / gaps.length >= REGULAR) {
      return cadence;
    }
  }
  return oncePerMonth(dates) ? "monthly" : null;
}

function nextAfter(dates: string[], cadence: Cadence): string {
  const last = dates[dates.length - 1];
  if (cadence === "weekly") return toIso(toDays(last) + 7);
  if (cadence === "biweekly") return toIso(toDays(last) + 14);
  if (cadence === "quarterly") return addMonths(last, 3);
  if (cadence === "yearly") return addMonths(last, 12);

  // Weekends shift a charge by a day or two, so aim for its usual day. The
  // usual day can sit either side of a month end, hence the checks on the gap.
  const day = Math.round(median(dates.slice(-5).map((d) => Number(d.slice(8)))));
  const gap = (iso: string) => toDays(iso) - toDays(last);
  let next = addMonths(last, 1, day);
  if (gap(next) < 16) next = addMonths(last, 2, day);
  else if (gap(next) > 45) next = addMonths(last, 0, day);
  return next;
}

/** When a charge falls due, from its next date to `untilIso`. A late one is expected today. */
export function dueDates(
  { nextDate, cadence }: Pick<RecurringCharge, "nextDate" | "cadence">,
  todayIso: string,
  untilIso: string
): string[] {
  const step = (n: number) => {
    if (cadence === "weekly") return toIso(toDays(nextDate) + 7 * n);
    if (cadence === "biweekly") return toIso(toDays(nextDate) + 14 * n);
    return addMonths(nextDate, n * { monthly: 1, quarterly: 3, yearly: 12 }[cadence]);
  };
  const dates: string[] = [];
  for (let n = 0, date = nextDate; date <= untilIso; date = step(++n)) {
    if (date >= todayIso) dates.push(date);
    else if (n === 0) dates.push(todayIso);
  }
  return dates;
}

function toCharge(key: string, charges: RecurringInput[], todayIso: string): RecurringCharge | null {
  // Two charges on one day are one visit as far as timing goes
  const dates = [...new Set(charges.map((c) => c.date))];
  const cadence = findCadence(dates);
  if (!cadence) return null;

  const latest = charges[charges.length - 1];
  const amounts = charges.map((c) => c.gross);
  const typical = median(amounts);
  const kind = kindOf(latest.detail);
  const pairs = amounts.slice(1).map((a, i) => samePrice(a, amounts[i]));
  const fixed =
    cadence === "yearly"
      ? Math.abs(latest.gross - amounts[amounts.length - 2]) <= 0.25 * latest.gross
      : pairs.filter(Boolean).length / pairs.length >= 0.6;
  // Only bills and transfers are expected to change amount every time
  if (!fixed) {
    if (kind !== "bill" && kind !== "transfer") return null;
    if (median(amounts.map((a) => Math.abs(a - typical))) > 0.4 * typical) return null;
  }

  let priceChange: RecurringCharge["priceChange"] = null;
  if (fixed) {
    const i = amounts.findLastIndex((a, n) => n > 0 && !samePrice(a, amounts[n - 1]));
    if (i > 0 && toDays(todayIso) - toDays(charges[i].date) <= PRICE_CHANGE_DAYS) {
      priceChange = { from: amounts[i - 1], to: latest.gross, date: charges[i].date };
    }
  }

  const amount = fixed ? latest.gross : round2(median(amounts.slice(-6)));
  const nextDate = nextAfter(dates, cadence);
  return {
    key,
    store: latest.merchantKey,
    name: latest.name,
    kind,
    cadence,
    amount,
    varies: !fixed,
    monthlyAmount: round2(amount * CADENCES[cadence].perMonth),
    lastDate: latest.date,
    nextDate,
    ended: toDays(todayIso) - toDays(nextDate) > CADENCES[cadence].grace,
    priceChange,
    latestId: latest.id,
    transactionIds: charges.map((c) => c.id),
    count: charges.length,
  };
}

/**
 * Find every charge that repeats. A store counts as one repeating charge when
 * its payments are regular. Otherwise each price is tried separately, since one
 * company can bill for several things, such as storage and music.
 */
export function findRecurring(entries: RecurringInput[], todayIso: string): RecurringCharge[] {
  const stores = new Map<string, RecurringInput[]>();
  for (const e of [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    if (e.gross <= 0 || !e.merchantKey || HABITS.test(e.detail ?? "")) continue;
    stores.set(e.merchantKey, [...(stores.get(e.merchantKey) ?? []), e]);
  }

  return [...stores]
    .flatMap(([store, charges]) => {
      const whole = toCharge(store, charges, todayIso);
      if (whole) return [whole];
      const byPrice = Map.groupBy(charges, (c) => c.gross.toFixed(2));
      return [...byPrice].flatMap(([price, same]) => {
        // Yearly needs only two charges, too few to trust when the price is
        // the only thing they share
        const charge = same.length >= 3 ? toCharge(`${store}|${price}`, same, todayIso) : null;
        return charge ? [charge] : [];
      });
    })
    .sort((a, b) => (a.nextDate < b.nextDate ? -1 : a.nextDate > b.nextDate ? 1 : b.amount - a.amount));
}

/** What a set of charges costs in an average month. */
export const monthlyTotal = (charges: RecurringCharge[]): number =>
  round2(charges.reduce((sum, c) => sum + c.monthlyAmount, 0));
