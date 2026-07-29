import { prettyCategory } from "./insights";

/**
 * Human label for a Plaid detailed category. The detail always carries its
 * primary as a prefix, so stripping it leaves the useful part:
 * FOOD_AND_DRINK_FAST_FOOD -> "Fast Food".
 */
export function detailLabel(detail: string, primary: string | null): string {
  if (primary && detail.startsWith(`${primary}_`)) {
    return prettyCategory(detail.slice(primary.length + 1));
  }
  return prettyCategory(detail);
}

export type BudgetGroupKey = "NEEDS" | "WANTS" | "SAVINGS" | "OTHER";

/** The three real groups. OTHER is a holding pen and is handled separately. */
export const GROUP_META: { key: BudgetGroupKey; label: string; color: string }[] = [
  { key: "NEEDS", label: "Needs", color: "#396e77" },
  { key: "WANTS", label: "Wants", color: "#5c7f46" },
  { key: "SAVINGS", label: "Savings", color: "#7c3f4e" },
];

export const OTHER_META = { key: "OTHER" as const, label: "Other", color: "#8a8f98" };

/** Muted accents — easier on the eye than Tailwind's saturated defaults. */
export const GOOD = "#5c7f46";
export const BAD = "#a8565c";

/**
 * Savings works the other way round: putting money aside is the goal, so
 * falling short of the target is the bad case.
 */
export const isFavourable = (group: BudgetGroupKey, spent: number, budget: number): boolean =>
  group === "SAVINGS" ? spent >= budget : spent <= budget;

export type RolloverInfo = {
  enabled: boolean;
  cap: number | null;
  resetMonths: number | null;
  resetFrom: string | null;
};

export type CategoryNode = {
  id: string;
  name: string;
  group: BudgetGroupKey;
  /** Limit for this month including any rollover carry; a parent sums its children. */
  budget: number;
  /** The limit before rollover is applied. */
  baseBudget: number;
  /** Balance carried in from previous months; positive means extra to spend. */
  carry: number;
  rollover: RolloverInfo;
  spent: number;
  children: CategoryNode[];
};

export const nodeBudget = (n: CategoryNode): number =>
  n.children.length > 0 ? n.children.reduce((s, c) => s + nodeBudget(c), 0) : n.budget;

export const nodeSpent = (n: CategoryNode): number =>
  n.spent + n.children.reduce((s, c) => s + nodeSpent(c), 0);

export function groupTotals(nodes: CategoryNode[], group: BudgetGroupKey) {
  const inGroup = nodes.filter((n) => n.group === group);
  const budget = inGroup.reduce((s, n) => s + nodeBudget(n), 0);
  const spent = inGroup.reduce((s, n) => s + nodeSpent(n), 0);
  return { budget: round2(budget), spent: round2(spent) };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
