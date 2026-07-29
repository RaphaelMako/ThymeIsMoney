import { round2 } from "./categories";

export type RolloverSettings = {
  enabled: boolean;
  /** Absolute ceiling on a carried balance, in either direction. null = uncapped. */
  cap: number | null;
  /** Zero an untouched balance after this many idle months. null = never expires. */
  resetMonths: number | null;
  /** Manual reset: months before this are ignored entirely. */
  resetFrom: string | null;
};

export type RolloverPoint = {
  month: string;
  /** Balance carried *into* this month. */
  carryIn: number;
  base: number;
  /** base + carryIn — what's actually available this month. */
  effective: number;
  spent: number;
  /** Balance carried out of this month, after cap and expiry. */
  carryOut: number;
};

/**
 * Walk the months in order, carrying each month's surplus or overspend into
 * the next. A positive balance means extra to spend; a negative one eats into
 * the following month.
 *
 * The balance is clamped to `cap` in both directions, wiped after
 * `resetMonths` consecutive months with no spending, and ignores anything
 * before `resetFrom` so a manual reset starts the run again from zero.
 */
export function rolloverSeries(
  months: string[],
  base: number,
  spentByMonth: Record<string, number>,
  settings: RolloverSettings
): RolloverPoint[] {
  const points: RolloverPoint[] = [];
  let carry = 0;
  let idleMonths = 0;

  for (const month of months) {
    const beforeReset = settings.resetFrom != null && month < settings.resetFrom;
    if (beforeReset) carry = 0;

    const carryIn = settings.enabled && !beforeReset ? carry : 0;
    const spent = round2(spentByMonth[month] ?? 0);
    const effective = round2(base + carryIn);

    // Months before a manual reset contribute nothing forward, so the balance
    // genuinely starts again from zero rather than leaking across the reset.
    let carryOut = settings.enabled && !beforeReset ? round2(effective - spent) : 0;

    if (spent === 0) idleMonths += 1;
    else idleMonths = 0;

    // An untouched balance goes stale rather than compounding forever
    if (settings.resetMonths != null && idleMonths >= settings.resetMonths) {
      carryOut = 0;
      idleMonths = 0;
    }
    if (settings.cap != null) {
      carryOut = Math.max(-settings.cap, Math.min(settings.cap, carryOut));
    }

    points.push({ month, carryIn, base, effective, spent, carryOut });
    carry = carryOut;
  }

  return points;
}

/** The balance carried into `month`, i.e. what today's budget is adjusted by. */
export function carryInto(
  months: string[],
  month: string,
  base: number,
  spentByMonth: Record<string, number>,
  settings: RolloverSettings
): number {
  if (!settings.enabled) return 0;
  const upTo = months.filter((m) => m < month);
  if (upTo.length === 0) return 0;
  const series = rolloverSeries(upTo, base, spentByMonth, settings);
  return series[series.length - 1]?.carryOut ?? 0;
}
