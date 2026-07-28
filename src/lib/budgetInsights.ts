import { nodeBudget, round2, type BudgetGroupKey, type CategoryNode } from "./categories";

export type FlatCategory = {
  id: string;
  name: string;
  group: BudgetGroupKey;
  budget: number;
  /** month -> spend, including descendants */
  monthly: Record<string, number>;
};

/** Flatten the tree, rolling each node's descendants into its monthly spend. */
export function flattenForAnalysis(
  nodes: CategoryNode[],
  monthlySpend: Record<string, Record<string, number>>
): FlatCategory[] {
  const out: FlatCategory[] = [];

  const monthlyFor = (node: CategoryNode): Record<string, number> => {
    const totals: Record<string, number> = { ...(monthlySpend[node.id] ?? {}) };
    for (const child of node.children) {
      for (const [month, value] of Object.entries(monthlyFor(child))) {
        totals[month] = round2((totals[month] ?? 0) + value);
      }
    }
    return totals;
  };

  const walk = (list: CategoryNode[]) => {
    for (const node of list) {
      out.push({
        id: node.id,
        name: node.name,
        group: node.group,
        budget: nodeBudget(node),
        monthly: monthlyFor(node),
      });
      walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

export type Insight = { id: string; tone: "over" | "under" | "on-track" | "neutral"; text: string };

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/**
 * Rule-based observations about the last few months. Deliberately not
 * LLM-generated — these are deterministic readings of the same numbers the
 * visualizer plots.
 */
export function buildInsights(
  categories: FlatCategory[],
  months: string[],
  currentMonth: string
): Insight[] {
  const insights: Insight[] = [];
  // Ignore the in-progress month when judging consistency
  const closed = months.filter((m) => m < currentMonth).slice(-6);
  if (closed.length === 0) return insights;

  const withRatios = categories
    .filter((c) => c.budget > 0)
    .map((c) => {
      const ratios = closed.map((m) => (c.monthly[m] ?? 0) / c.budget);
      const active = ratios.filter((r) => r > 0);
      return {
        ...c,
        ratios,
        average: active.length ? active.reduce((a, b) => a + b, 0) / active.length : 0,
        overMonths: ratios.filter((r) => r > 1.05).length,
        underMonths: ratios.filter((r) => r > 0 && r < 0.8).length,
        nearMonths: ratios.filter((r) => r >= 0.9 && r <= 1.1).length,
      };
    });

  for (const c of [...withRatios].sort((a, b) => b.average - a.average)) {
    if (c.overMonths >= 2) {
      insights.push({
        id: `over-${c.id}`,
        tone: "over",
        text: `Your ${c.name} spending is consistently above its budgeted amount — over in ${c.overMonths} of the last ${closed.length} months, averaging ${Math.round(c.average * 100)}% of budget. Perhaps you may want to adjust your budget to account for more spending.`,
      });
    }
  }

  for (const c of withRatios) {
    if (c.nearMonths >= 2 && c.overMonths === 0) {
      insights.push({
        id: `near-${c.id}`,
        tone: "on-track",
        text: `Your ${c.name} spending hovers around its projected budget — good job!`,
      });
    }
  }

  for (const c of [...withRatios].sort((a, b) => a.average - b.average)) {
    if (c.underMonths >= 2 && c.average > 0) {
      insights.push({
        id: `under-${c.id}`,
        tone: "under",
        text: `Your ${c.name} spending is consistently below its budget, averaging ${Math.round(c.average * 100)}%. Perhaps you may want to adjust your budget to account for smaller spending, and reallocate the difference towards more savings or other categories.`,
      });
    }
  }

  // Anything budgeted but never touched
  const unused = withRatios.filter((c) => c.ratios.every((r) => r === 0));
  if (unused.length > 0) {
    insights.push({
      id: "unused",
      tone: "neutral",
      text: `${unused.length === 1 ? `${unused[0].name} has` : `${unused.length} categories have`} a budget but no spending in the last ${closed.length} months — worth removing or reallocating.`,
    });
  }

  const biggest = [...withRatios]
    .map((c) => ({ c, gap: (c.monthly[closed[closed.length - 1]] ?? 0) - c.budget }))
    .filter((x) => x.gap > 0)
    .sort((a, b) => b.gap - a.gap)[0];
  if (biggest) {
    insights.push({
      id: `biggest-${biggest.c.id}`,
      tone: "over",
      text: `${biggest.c.name} was your largest overspend last month, at ${currency.format(biggest.gap)} above its budget.`,
    });
  }

  return insights;
}
