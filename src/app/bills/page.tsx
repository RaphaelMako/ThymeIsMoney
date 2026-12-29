import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { categoryPath, loadBudgetPage } from "@/lib/budgetPage";
import { loadCategoryPayload } from "@/lib/categoryPayload";
import { db } from "@/lib/db";
import { findRecurring } from "@/lib/recurring";
import { loadSpending } from "@/lib/spending";
import AppShell from "@/components/AppShell";
import BillsClient, { type BillRow } from "@/components/BillsClient";
import CategoryModalProvider from "@/components/CategoryModal";

export const metadata = { title: "Bills & subscriptions — Thyme" };

export default async function BillsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const todayIso = new Date().toISOString().slice(0, 10);
  const [spending, budget, payload, dismissals] = await Promise.all([
    loadSpending(userId),
    loadBudgetPage(userId, todayIso),
    loadCategoryPayload(userId),
    db.recurringDismissal.findMany({ where: { userId }, select: { key: true } }),
  ]);

  const hidden = new Set(dismissals.map((d) => d.key));
  const byId = new Map(spending.map((e) => [e.id, e]));
  const rows: BillRow[] = findRecurring(spending, todayIso).map((c) => {
    const entry = byId.get(c.latestId)!;
    const [categoryId] = categoryPath(budget.index, entry.detail, entry.categoryId);
    return {
      ...c,
      category: categoryId ? { id: categoryId, name: budget.index.names[categoryId] } : null,
      dismissed: hidden.has(c.key),
    };
  });

  return (
    <AppShell monthlyIncome={payload.monthlyIncome}>
      <CategoryModalProvider
        transactions={payload.transactions}
        budgets={payload.budgets}
        todayIso={todayIso}
      >
        <BillsClient rows={rows} todayIso={todayIso} />
      </CategoryModalProvider>
    </AppShell>
  );
}
