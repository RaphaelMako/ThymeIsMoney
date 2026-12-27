/**
 * Every colour the app draws with, in one place.
 *
 * Tailwind classes cover the chrome (`bg-thyme-800`, `text-bad-600` — see the
 * `@theme` block in `globals.css`). This file covers the colours that have to
 * be real values instead: SVG fills, Recharts props and inline styles.
 *
 * Keep the two in step — the group colours here are the same hexes the
 * `thyme-*`, `good-*` and `bad-*` scales are anchored on.
 */

import type { BudgetGroupKey } from "./categories";

/** The three groups that actually receive a share of income. */
export type CoreGroupKey = Extract<BudgetGroupKey, "NEEDS" | "WANTS" | "SAVINGS">;

export type GroupMeta<K extends BudgetGroupKey = BudgetGroupKey> = {
  key: K;
  label: string;
  color: string;
  /** Shown wherever the groups need explaining rather than just naming. */
  blurb: string;
};

/** The three real groups, in budget order. OTHER is a holding pen — see below. */
export const GROUP_META: GroupMeta<CoreGroupKey>[] = [
  {
    key: "NEEDS",
    label: "Needs",
    color: "#396e77",
    blurb: "Rent, groceries, transport, bills",
  },
  {
    key: "WANTS",
    label: "Wants",
    color: "#5c7f46",
    blurb: "Eating out, entertainment, travel",
  },
  {
    key: "SAVINGS",
    label: "Savings",
    color: "#7c3f4e",
    blurb: "Transfers to savings and investments",
  },
];

/** Unplaced categories. Deliberately outside GROUP_META so it never gets budgeted. */
export const OTHER_META: GroupMeta<"OTHER"> = {
  key: "OTHER",
  label: "Other",
  color: "#8a8f98",
  blurb: "Not yet placed into a group",
};

/** Muted accents — easier on the eye than Tailwind's saturated green/red. */
export const GOOD = "#5c7f46";
export const BAD = "#a8565c";

/**
 * The three-series palette shared by the category modal, the comparison chart
 * and the budget hero: light for actual spend, mid for the average, dark for
 * the budget line. Reading darker = more authoritative is the whole point, so
 * don't reorder these without changing all three.
 */
export const CHART = {
  spend: "#85C3CE",
  average: "#396E77",
  budget: "#1B4C54",
  /** The budget hero's total pair, kept green to separate it from the groups. */
  totalSpent: "#8FBF7F",
  totalBudget: "#1E5B33",
} as const;

/**
 * Categorical palette for charts plotting many categories at once, where the
 * three-tone CHART scale has nothing to say. Ordered so adjacent entries stay
 * distinguishable when a chart only uses the first few.
 */
export const SERIES_PALETTE = [
  "#85C3CE",
  "#5c7f46",
  "#a06fa8",
  "#396E77",
  "#c08a3e",
  "#7c3f4e",
  "#4f8f8a",
  "#8f6b4f",
];

/** Green under budget, amber near it, red over. `null` means no spend at all. */
export function heatColor(ratio: number | null): string {
  if (ratio === null) return "#f4f4f5";
  if (ratio > 1.15) return "#a8565c";
  if (ratio > 1.0) return "#cf9a70";
  if (ratio > 0.9) return "#d3c37f";
  if (ratio > 0.5) return "#84a473";
  return "#bcd6b0";
}

/* --------------------------------------------------------------- Recharts */

/** Shared Recharts tooltip chrome, so every chart's popup matches. */
export const tooltipStyle = {
  fontSize: 12,
  borderRadius: 8,
  border: "1px solid #e4e4e7",
} as const;

/** Axis styling shared by the charts that show their axes. */
export const axisTick = { fontSize: 10, fill: "#71717a" } as const;
export const axisLine = { stroke: "#d4d4d8" } as const;
