import { categoryPath, loadBudgetPage } from "./budgetPage";
import { groupAllocations, type BudgetGroupKey } from "./categories";
import { db } from "./db";
import {
  billsDue,
  everydayPerDay,
  nextMonth,
  runningTotal,
  type ProjectionMonth,
  type UpcomingItem,
} from "./projection";
import { findRecurring } from "./recurring";
import { loadSpending } from "./spending";

export type Upcoming = {
  /** This month, then next month. */
  months: [ProjectionMonth, ProjectionMonth];
  /** An ordinary day's spending outside the bills. */
  everyday: number;
};

/** Bills and plans still to come, and what they do to this month and next. */
export async function loadUpcoming(userId: string, todayIso: string): Promise<Upcoming> {
  const thisMonth = todayIso.slice(0, 7);
  const [spending, budget, dismissals, planned] = await Promise.all([
    loadSpending(userId),
    loadBudgetPage(userId, todayIso),
    db.recurringDismissal.findMany({ where: { userId }, select: { key: true } }),
    // A plan whose day has passed should be a real transaction by now
    db.plannedExpense.findMany({
      where: { userId, date: { gte: new Date(`${todayIso}T00:00:00Z`) } },
      orderBy: { date: "asc" },
    }),
  ]);

  const groups = new Map(
    [...budget.nodes, ...budget.unplaced].map((n) => [n.id, n.group] as const)
  );
  /** The top-level category, and so the group, that a category sits in. */
  const place = (path: string[]): { categoryId: string | null; group: BudgetGroupKey } => {
    const categoryId = path.at(-1) ?? null;
    return { categoryId, group: (categoryId && groups.get(categoryId)) || "OTHER" };
  };

  // Only money that belongs to a category counts, as in the Budget section
  const entries = spending.flatMap((e) => {
    const path = categoryPath(budget.index, e.detail, e.categoryId);
    return path.length > 0 ? [{ ...e, ...place(path) }] : [];
  });
  const byId = new Map(entries.map((e) => [e.id, e]));

  const hidden = new Set(dismissals.map((d) => d.key));
  const charges = findRecurring(entries, todayIso).filter((c) => !hidden.has(c.key));
  const active = charges.filter((c) => !c.ended);

  const upcomingIn = (month: string): UpcomingItem[] =>
    [
      ...billsDue(active, month, todayIso).map(({ charge, date }): UpcomingItem => {
        const latest = byId.get(charge.latestId)!;
        return {
          id: `${charge.key}|${date}`,
          date,
          name: charge.name,
          amount: charge.amount,
          source: "bill",
          categoryId: latest.categoryId,
          group: latest.group,
        };
      }),
      ...planned.flatMap((p): UpcomingItem[] => {
        const date = p.date.toISOString().slice(0, 10);
        if (!date.startsWith(month)) return [];
        return [
          {
            id: p.id,
            date,
            name: p.name,
            amount: Number(p.amount),
            source: "planned",
            ...place(categoryPath(budget.index, null, p.categoryId)),
          },
        ];
      }),
    ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.amount - a.amount));

  const build = (month: string): ProjectionMonth => {
    const current = month === thisMonth;
    const allocations = budget.profile
      ? groupAllocations(
          budget.profile,
          // Extra income is only known once it arrives
          current ? budget.windfall : { ...budget.windfall, amount: 0 },
          budget.nodes
        )
      : { NEEDS: 0, WANTS: 0, SAVINGS: 0 };
    return {
      month,
      actual: runningTotal(entries, month, todayIso),
      upcoming: upcomingIn(month),
      budget: allocations.NEEDS + allocations.WANTS + allocations.SAVINGS,
      flexible: {
        budget: allocations.NEEDS + allocations.WANTS,
        spent: entries
          .filter((e) => e.date.startsWith(month) && e.group !== "SAVINGS")
          .reduce((sum, e) => sum + e.amount, 0),
      },
    };
  };

  return {
    months: [build(thisMonth), build(nextMonth(thisMonth))],
    everyday: everydayPerDay(entries, charges, todayIso),
  };
}
