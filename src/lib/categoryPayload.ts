import { categoryPath, loadBudgetPage } from "./budgetPage";
import { hasBudget, nodeBudget, type CategoryNode } from "./categories";
import type { CategoryBudget, CategoryTxn } from "./categoryDetail";
import { loadSpending } from "./spending";

/** Everything the category detail modal needs, for any page that mounts it. */
export async function loadCategoryPayload(userId: string): Promise<{
  transactions: CategoryTxn[];
  /** Category id -> this month's budget. Categories without one are left out. */
  budgets: Record<string, CategoryBudget>;
  monthlyIncome: number | null;
}> {
  const [spending, budget] = await Promise.all([
    loadSpending(userId),
    loadBudgetPage(userId, new Date().toISOString().slice(0, 10)),
  ]);

  const budgets: Record<string, CategoryBudget> = {};
  const collect = (nodes: CategoryNode[]) => {
    for (const node of nodes) {
      if (hasBudget(node)) {
        budgets[node.id] = { amount: Math.max(nodeBudget(node), 0), group: node.group };
      }
      collect(node.children);
    }
  };
  collect([...budget.nodes, ...budget.unplaced]);

  return {
    transactions: spending.flatMap((t) => {
      const categories = categoryPath(budget.index, t.detail, t.categoryId);
      return categories.length > 0
        ? [{ id: t.id, name: t.name, date: t.date, amount: t.amount, categories }]
        : [];
    }),
    budgets,
    monthlyIncome: budget.profile?.monthlyIncome || null,
  };
}
