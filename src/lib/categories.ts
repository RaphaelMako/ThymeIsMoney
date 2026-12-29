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

// Group labels and colours live in `./theme` — this module is shape and maths.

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

/** Whether a budget has been set, even if last month's overspend has used it all up. */
export const hasBudget = (n: CategoryNode): boolean =>
  n.children.length > 0 ? n.children.some(hasBudget) : n.baseBudget > 0;

/**
 * What each group gets this month: its share of income, plus any unplanned
 * income routed to it. A windfall aimed at one category lands in its group.
 */
export function groupAllocations(
  profile: { monthlyIncome: number; needsPct: number; wantsPct: number; savingsPct: number },
  windfall: { amount: number; target: string; targetCategoryId: string | null },
  nodes: CategoryNode[]
): Record<"NEEDS" | "WANTS" | "SAVINGS", number> {
  const allocations = {
    NEEDS: profile.monthlyIncome * profile.needsPct,
    WANTS: profile.monthlyIncome * profile.wantsPct,
    SAVINGS: profile.monthlyIncome * profile.savingsPct,
  };
  const target =
    windfall.target === "CATEGORY"
      ? nodes.find((n) => n.id === windfall.targetCategoryId)?.group
      : windfall.target;
  if (windfall.amount > 0 && target && target in allocations) {
    allocations[target as keyof typeof allocations] += windfall.amount;
  }
  return allocations;
}

export function groupTotals(nodes: CategoryNode[], group: BudgetGroupKey) {
  const inGroup = nodes.filter((n) => n.group === group);
  const budget = inGroup.reduce((s, n) => s + nodeBudget(n), 0);
  const spent = inGroup.reduce((s, n) => s + nodeSpent(n), 0);
  return { budget: round2(budget), spent: round2(spent) };
}

/** A category the user can file a transaction under. */
export type CategoryOption = { id: string; name: string; group: BudgetGroupKey };

/** Every category in the tree as a flat list, by name. */
export const categoryOptions = (nodes: CategoryNode[]): CategoryOption[] =>
  nodes
    .flatMap((n) => [{ id: n.id, name: n.name, group: n.group }, ...categoryOptions(n.children)])
    .sort((a, b) => a.name.localeCompare(b.name));

export const round2 = (n: number) => Math.round(n * 100) / 100;
