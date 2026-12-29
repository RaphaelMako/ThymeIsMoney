/**
 * Every colour the app draws with, in one place.
 *
 * Tailwind classes cover the chrome (`bg-thyme-800`, `text-bad-600` — see the
 * `@theme` block in `globals.css`). This file covers the colours that have to
 * be real values instead: SVG fills, Recharts props and inline styles.
 *
 * Most are CSS variables, defined for light and dark mode in `globals.css`, so
 * a chart changes with the theme without re-rendering. Plain hexes work on both.
 */

import type { BudgetGroupKey } from "./categories";

/** The three groups that actually receive a share of income. */
export type CoreGroupKey = Extract<BudgetGroupKey, "NEEDS" | "WANTS" | "SAVINGS">;

export type GroupMeta<K extends BudgetGroupKey = BudgetGroupKey> = {
  key: K;
  label: string;
  color: string;
  /** Text drawn on top of `color`. */
  ink: string;
  /** Shown wherever the groups need explaining rather than just naming. */
  blurb: string;
};

/** The three real groups, in budget order. OTHER is a holding pen — see below. */
export const GROUP_META: GroupMeta<CoreGroupKey>[] = [
  {
    key: "NEEDS",
    label: "Needs",
    color: "#396e77",
    ink: "#ffffff",
    blurb: "Rent, groceries, transport, bills",
  },
  {
    key: "WANTS",
    label: "Wants",
    color: "#85c3ce",
    ink: "#171717",
    blurb: "Eating out, entertainment, travel",
  },
  {
    key: "SAVINGS",
    label: "Savings",
    color: "#528a53",
    ink: "#ffffff",
    blurb: "Transfers to savings and investments",
  },
];

/** Unplaced categories. Deliberately outside GROUP_META so it never gets budgeted. */
export const OTHER_META: GroupMeta<"OTHER"> = {
  key: "OTHER",
  label: "Other",
  color: "#8a8f98",
  ink: "#ffffff",
  blurb: "Not yet placed into a group",
};

/** The dashboard's Budget section draws the groups as three teals instead. */
export const DASHBOARD_GROUP_COLORS: Record<BudgetGroupKey, string> = {
  NEEDS: "var(--dash-needs)",
  WANTS: "var(--dash-wants)",
  SAVINGS: "var(--dash-savings)",
  OTHER: "var(--dash-other)",
};

/** Muted accents — easier on the eye than Tailwind's saturated green/red. */
export const GOOD = "var(--color-good-600)";
export const BAD = "var(--color-bad-600)";

/**
 * The three-series palette shared by the category modal, the comparison chart
 * and the budget hero: light for actual spend, mid for the average, dark for
 * the budget line. Reading darker = more authoritative is the whole point, so
 * don't reorder these without changing all three.
 */
export const CHART = {
  spend: "var(--chart-spend)",
  average: "var(--chart-average)",
  budget: "var(--chart-budget)",
  /** The budget hero's total pair, kept green to separate it from the groups. */
  totalSpent: "var(--chart-total-spent)",
  totalBudget: "var(--chart-total-budget)",
} as const;

/** The same three steps in red, for a category that has gone over its budget. */
export const CHART_OVER = {
  spend: "var(--chart-over-spend)",
  average: "var(--chart-over-average)",
  budget: "var(--chart-over-budget)",
} as const;

/**
 * Categorical palette for charts plotting many categories at once, where the
 * three-tone CHART scale has nothing to say. Ordered so adjacent entries stay
 * distinguishable when a chart only uses the first few.
 */
export const SERIES_PALETTE = [
  CHART.spend,
  GOOD,
  "#a06fa8",
  CHART.average,
  "#c08a3e",
  "var(--series-plum)",
  "#4f8f8a",
  "#8f6b4f",
];

/** Green under budget, amber near it, red over. `null` means no spend at all. */
export function heatColor(ratio: number | null): string {
  if (ratio === null) return "var(--heat-empty)";
  if (ratio > 1.15) return "#a8565c";
  if (ratio > 1.0) return "#cf9a70";
  if (ratio > 0.9) return "#d3c37f";
  if (ratio > 0.5) return "#84a473";
  return "#bcd6b0";
}

/* --------------------------------------------------------------- Recharts */

/** Shared Recharts tooltip chrome, so every chart's popup matches. */
export const tooltipStyle = {
  fontSize: 14,
  borderRadius: 8,
  border: "1px solid var(--color-zinc-200)",
  backgroundColor: "var(--surface)",
  color: "var(--foreground)",
} as const;

/** Axis styling shared by the charts that show their axes. */
export const axisTick = { fontSize: 12, fill: "var(--color-zinc-500)" } as const;
export const axisLine = { stroke: "var(--color-zinc-300)" } as const;
