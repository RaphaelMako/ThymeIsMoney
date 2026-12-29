import { flattenForAnalysis } from "./budgetInsights";
import { hasBudget, nodeBudget, round2, type BudgetGroupKey, type CategoryNode } from "./categories";
import type { CategoryRow } from "./insights";

export type ComparisonRow = CategoryRow & {
  group: BudgetGroupKey;
  /** Undefined when the category still needs a budget. */
  monthlyBudget?: number;
  /** Bills and plans still to come this month, not in `thisMonth`. */
  upcoming: number;
  /** First month of use, so the average is just this month's figure. */
  isNew: boolean;
};

/**
 * This month, the average month and the budget for each of the user's own
 * categories, with nested categories rolled into their parent. The average
 * divides by every earlier month with any activity, not just the months the
 * category appears in.
 */
export function comparisonRows(
  nodes: CategoryNode[],
  monthlySpend: Record<string, Record<string, number>>,
  currentMonth: string,
  /** Still to come this month, by top-level category. */
  upcoming: Record<string, number> = {}
): ComparisonRow[] {
  const priorMonths = new Set(
    Object.values(monthlySpend)
      .flatMap((months) => Object.keys(months))
      .filter((m) => m < currentMonth)
  );
  const flat = new Map(flattenForAnalysis(nodes, monthlySpend).map((c) => [c.id, c]));

  return nodes
    .map((node) => {
      const monthly = flat.get(node.id)?.monthly ?? {};
      const thisMonth = round2(monthly[currentMonth] ?? 0);
      const prior = Object.entries(monthly).filter(([month]) => month < currentMonth);
      const isNew = prior.length === 0;
      const priorTotal = prior.reduce((sum, [, amount]) => sum + amount, 0);
      return {
        category: node.id,
        label: node.name,
        group: node.group,
        thisMonth,
        upcoming: upcoming[node.id] ?? 0,
        monthlyAverage: isNew ? thisMonth : round2(priorTotal / priorMonths.size),
        isNew,
        monthlyBudget: hasBudget(node) ? Math.max(nodeBudget(node), 0) : undefined,
      };
    })
    .filter((r) => r.thisMonth > 0 || r.monthlyAverage > 0 || r.upcoming > 0)
    .sort((a, b) => b.monthlyAverage - a.monthlyAverage);
}

/** Saving more than planned is a win, so Savings never counts as over budget. */
export const isOverBudget = (
  r: Pick<ComparisonRow, "group" | "thisMonth" | "monthlyBudget">
): boolean =>
  r.monthlyBudget !== undefined && r.group !== "SAVINGS" && r.thisMonth > r.monthlyBudget + 0.005;
