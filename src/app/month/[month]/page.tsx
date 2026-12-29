import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import SpendingTable from "@/components/SpendingTable";
import CategoryModalProvider from "@/components/CategoryModal";
import AppShell from "@/components/AppShell";
import { SECTION_TITLE } from "@/components/ui/sectionTitle";
import { buildSpendingRows } from "@/lib/spendingRows";
import { buildCreditOptions } from "@/lib/refunds";
import { loadSpending } from "@/lib/spending";
import { loadBudgetPage } from "@/lib/budgetPage";
import { currency, monthLabel } from "@/lib/format";
import { categoryOptions } from "@/lib/categories";
import { loadCategoryPayload } from "@/lib/categoryPayload";
import { budgetedTransactionsWhere } from "@/lib/budgetScope";

export default async function MonthPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) notFound();

  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);

  // A refund often lands a month or more after the purchase it belongs to
  const creditsEnd = new Date(end);
  creditsEnd.setUTCMonth(creditsEnd.getUTCMonth() + 3);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [transactions, deposits, categoryPayload, spending, budget] = await Promise.all([
    db.transaction.findMany({
      where: { ...budgetedTransactionsWhere(userId), date: { gte: start, lt: end } },
      orderBy: { date: "desc" },
      include: {
        _count: { select: { attachments: true } },
        offsetsAsExpense: { include: { credit: { select: { name: true, date: true } } } },
        offsetsAsCredit: { select: { amount: true } },
      },
    }),
    db.transaction.findMany({
      where: {
        ...budgetedTransactionsWhere(userId),
        amount: { lt: 0 },
        date: { gte: start, lt: creditsEnd },
      },
      orderBy: { date: "desc" },
      include: { offsetsAsCredit: { select: { amount: true } } },
    }),
    loadCategoryPayload(userId),
    loadSpending(userId),
    loadBudgetPage(userId, todayIso),
  ]);

  const { rows, totalSpend } = buildSpendingRows(transactions, spending, month, budget.index);
  const credits = buildCreditOptions(deposits);
  const categories = categoryOptions([...budget.nodes, ...budget.unplaced]);

  return (
    <AppShell monthlyIncome={categoryPayload.monthlyIncome}>
    <CategoryModalProvider
      transactions={categoryPayload.transactions}
      budgets={categoryPayload.budgets}
      todayIso={todayIso}
    >
    <div className="flex flex-1 flex-col bg-background">
      <header className="bg-thyme-900 px-6 py-10 text-white">
        <div className="mx-auto w-[85%]">
          <Link href="/" className="text-sm text-thyme-200 hover:text-white">
            ← Back to dashboard
          </Link>
          <h1 className="mt-3 text-3xl font-bold">{monthLabel(month)}</h1>
          <p className="mt-2 text-4xl font-bold tracking-tight">{currency.format(totalSpend)}</p>
          <p className="mt-1 text-xs text-thyme-200">Total spending this month.</p>
        </div>
      </header>

      <main className="mx-auto flex w-[85%] flex-1 flex-col gap-8 py-8">
        <section>
          <h2 className={`mb-4 ${SECTION_TITLE}`}>Spending</h2>
          <SpendingTable rows={rows} collapsible={false} credits={credits} categories={categories} />
        </section>
      </main>
    </div>
    </CategoryModalProvider>
    </AppShell>
  );
}
