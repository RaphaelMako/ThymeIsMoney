import { db } from "./db";
import { loadSpending } from "./spending";

import type { CategoryTxn } from "./categoryDetail";

/** Everything the category detail modal needs, for any page that mounts it. */
export async function loadCategoryPayload(userId: string): Promise<{
  transactions: CategoryTxn[];
  budgets: Record<string, number>;
  monthlyIncome: number | null;
}> {
  const [txns, profile] = await Promise.all([
    loadSpending(userId),
    db.budgetProfile.findFirst({
      where: { userId, isActive: true },
      include: { budgetCategories: { include: { category: true } } },
    }),
  ]);

  const budgets: Record<string, number> = {};
  for (const bc of profile?.budgetCategories ?? []) {
    const key = bc.category.plaidPrimary;
    if (key) budgets[key] = (budgets[key] ?? 0) + Number(bc.monthlyLimit);
  }

  return {
    transactions: txns.flatMap((t) =>
      t.primary
        ? [{ id: t.id, name: t.name, date: t.date, amount: t.amount, category: t.primary }]
        : []
    ),
    budgets,
    monthlyIncome: profile?.monthlyIncome != null ? Number(profile.monthlyIncome) : null,
  };
}
