import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { loadBudgetPage } from "@/lib/budgetPage";
import { loadCategoryPayload } from "@/lib/categoryPayload";
import AppShell from "@/components/AppShell";
import BudgetPageClient from "@/components/budget/BudgetPageClient";

export const metadata = { title: "Budget — Thyme" };

export default async function BudgetPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const todayIso = new Date().toISOString().slice(0, 10);
  const [data, payload] = await Promise.all([
    loadBudgetPage(userId, todayIso),
    loadCategoryPayload(userId),
  ]);

  if (!data.profile || data.profile.monthlyIncome <= 0) {
    return (
      <AppShell monthlyIncome={payload.monthlyIncome}>
        <div className="flex flex-1 flex-col bg-zinc-50">
          <header className="bg-thyme-900 px-6 py-16 text-white">
            <div className="mx-auto w-[85%]">
              <h1 className="text-4xl font-bold">Budget</h1>
              <p className="mt-2 text-base text-thyme-200">
                Set a monthly income to start building your 50/30/20 budget.
              </p>
            </div>
          </header>
          <main className="mx-auto w-[85%] py-12">
            <p className="mb-5 max-w-2xl text-lg text-zinc-600">
              You don&apos;t have a budget yet. Open the menu and choose Budget to enter your
              monthly take-home income — Thyme will seed your categories from your transaction
              history and split them across needs, wants and savings.
            </p>
            <Link
              href="/"
              className="rounded-xl bg-thyme-800 px-5 py-3 text-base font-bold text-white hover:bg-thyme-700"
            >
              Back to dashboard
            </Link>
          </main>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell monthlyIncome={payload.monthlyIncome}>
      <BudgetPageClient
        name={session.user.name ?? session.user.email ?? ""}
        nodes={data.nodes}
        months={data.months}
        monthlySpend={data.monthlySpend}
        merchants={data.merchants}
        todayIso={data.todayIso}
        income={data.profile.monthlyIncome}
        initialSplit={{
          needs: data.profile.needsPct,
          wants: data.profile.wantsPct,
          savings: data.profile.savingsPct,
        }}
      />
    </AppShell>
  );
}
