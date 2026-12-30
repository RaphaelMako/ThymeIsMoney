import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { calculateNetWorth } from "@/lib/networth";
import { isSpendCategory, pickBubbles, weeklySpendComparison } from "@/lib/insights";
import { categoryOptions, groupAllocations, groupTotals, nodeSpent, round2 } from "@/lib/categories";
import { comparisonRows } from "@/lib/comparison";
import { loadBudgetPage } from "@/lib/budgetPage";
import BalanceHero from "@/components/BalanceHero";
import BudgetCard, { type BudgetGroupSummary } from "@/components/BudgetCard";
import BudgetSetup from "@/components/BudgetSetup";
import CategoryBubbles from "@/components/CategoryBubbles";
import CategoryComparisonChart from "@/components/CategoryComparisonChart";
import PlaidLinkButton from "@/components/PlaidLinkButton";
import SpendingInsightCard from "@/components/SpendingInsightCard";
import SyncButton from "@/components/SyncButton";
import SpendingTable from "@/components/SpendingTable";
import CategoryModalProvider from "@/components/CategoryModal";
import AppShell from "@/components/AppShell";
import ProjectedMonth from "@/components/ProjectedMonth";
import PastMonths from "@/components/PastMonths";
import { SECTION_TITLE } from "@/components/ui/sectionTitle";
import { buildSpendingRows, categoryLabel } from "@/lib/spendingRows";
import { currency, dateTime, longDate } from "@/lib/format";
import { loadCategoryPayload } from "@/lib/categoryPayload";
import { buildCreditOptions } from "@/lib/refunds";
import { loadSpending } from "@/lib/spending";
import { loadUpcoming } from "@/lib/upcoming";
import { GROUP_META } from "@/lib/theme";
import AccountToggle from "@/components/AccountToggle";
import DisconnectBank from "@/components/DisconnectBank";
import { DISCONNECTED } from "@/lib/bankAccounts";

export default async function Home() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const thisMonthKey = todayIso.slice(0, 7);

  const [bankAccounts, transactions, budget, categoryPayload, spending, upcoming, banks] = await Promise.all([
    db.bankAccount.findMany({
      where: { plaidItem: { userId } },
      orderBy: { name: "asc" },
    }),
    db.transaction.findMany({
      where: { userId },
      orderBy: { date: "desc" },
      include: {
        _count: { select: { attachments: true } },
        offsetsAsExpense: { include: { credit: { select: { name: true, date: true } } } },
        offsetsAsCredit: { select: { amount: true } },
      },
    }),
    loadBudgetPage(userId, todayIso),
    loadCategoryPayload(userId),
    loadSpending(userId),
    loadUpcoming(userId, todayIso),
    db.plaidItem.findMany({
      where: { userId },
      select: { id: true, plaidItemId: true, institutionName: true, lastSyncedAt: true, accessToken: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const netWorth = calculateNetWorth(bankAccounts.filter((a) => a.isShared));
  // Budgets and spending only count accounts the user opted in
  const budgetedAccountIds = new Set(
    bankAccounts.filter((a) => a.includedInBudget).map((a) => a.id)
  );
  const budgetedTransactions = transactions.filter((t) =>
    budgetedAccountIds.has(t.bankAccountId)
  );
  const lastSyncedAt = banks.reduce<Date | null>(
    (latest, b) => (b.lastSyncedAt && (!latest || b.lastSyncedAt > latest) ? b.lastSyncedAt : latest),
    null
  );
  const plaidBanks = banks.filter((b) => !b.plaidItemId.startsWith("local-fixture"));
  const canSync = plaidBanks.some((b) => b.accessToken !== DISCONNECTED);
  const hasLinkedBank = bankAccounts.length > 0;
  const chartTransactions = budgetedTransactions.map((t) => ({
    date: t.date.toISOString().slice(0, 10),
    amount: Number(t.amount),
  }));
  const recent = budgetedTransactions.slice(0, 5);

  const spendTxns = spending.map((t) => ({ date: t.date, amount: t.amount, category: t.primary }));
  const weekly = weeklySpendComparison(spendTxns, todayIso);
  // Bills and plans still to come this month, by category and by group
  const stillToCome: Record<string, number> = {};
  for (const u of upcoming.months[0].upcoming) {
    for (const key of [u.group, ...(u.categoryId ? [u.categoryId] : [])]) {
      stillToCome[key] = round2((stillToCome[key] ?? 0) + u.amount);
    }
  }
  const comparison = comparisonRows(
    [...budget.nodes, ...budget.unplaced],
    budget.monthlySpend,
    thisMonthKey,
    stillToCome
  );
  const daysInMonth = new Date(today.getUTCFullYear(), today.getUTCMonth() + 1, 0).getDate();
  const bubbles = pickBubbles(
    // Moving money or paying a loan isn't a spending habit, and a first month
    // has no "usual" to compare with
    comparison.filter(
      (r) => r.group !== "SAVINGS" && !r.isNew && isSpendCategory(budget.index.primaries[r.category])
    ),
    today.getUTCDate() / daysInMonth
  );
  const overspending = bubbles.filter((b) => b.direction === "over");
  const saving = bubbles.filter((b) => b.direction === "under");

  // The active profile's own split and groups, the same figures as the budget page
  let budgetGroups: BudgetGroupSummary[] | null = null;
  if (budget.profile && budget.profile.monthlyIncome > 0) {
    const allocations = groupAllocations(budget.profile, budget.windfall, budget.nodes);
    budgetGroups = GROUP_META.map((g) => ({
      group: g.key,
      label: g.label,
      spent: groupTotals(budget.nodes, g.key).spent,
      upcoming: stillToCome[g.key] ?? 0,
      allocated: allocations[g.key],
    }));
    const unplacedSpent = budget.unplaced.reduce((sum, n) => sum + nodeSpent(n), 0);
    const unplacedUpcoming = stillToCome.OTHER ?? 0;
    if (unplacedSpent > 0 || unplacedUpcoming > 0) {
      budgetGroups.push({
        group: "OTHER",
        label: "Other",
        spent: unplacedSpent,
        upcoming: unplacedUpcoming,
        allocated: null,
      });
    }
  }

  // This Month's Spending table
  const { rows: monthRows } = buildSpendingRows(budgetedTransactions, spending, thisMonthKey, budget.index);

  const categories = categoryOptions([...budget.nodes, ...budget.unplaced]);

  // Deposits available to attach to an expense as a repayment
  const credits = buildCreditOptions(budgetedTransactions).slice(0, 40);

  // Past months with any activity, newest first
  const pastMonths = [
    ...new Set(
      budgetedTransactions
        .map((t) => t.date.toISOString().slice(0, 7))
        .filter((m) => m < thisMonthKey)
    ),
  ].sort((a, b) => (a < b ? 1 : -1));

  // Suggest income from deposits categorized as income by Plaid
  const incomeMonths = new Map<string, number>();
  for (const t of budgetedTransactions) {
    if (Number(t.amount) < 0 && t.plaidCategoryPrimary === "INCOME") {
      const month = t.date.toISOString().slice(0, 7);
      incomeMonths.set(month, (incomeMonths.get(month) ?? 0) + Math.abs(Number(t.amount)));
    }
  }
  const suggestedIncome =
    incomeMonths.size > 0
      ? [...incomeMonths.values()].reduce((a, b) => a + b, 0) / incomeMonths.size
      : null;

  return (
    <AppShell monthlyIncome={categoryPayload.monthlyIncome}>
    <CategoryModalProvider
      transactions={categoryPayload.transactions}
      budgets={categoryPayload.budgets}
      todayIso={todayIso}
    >
    <div className="flex flex-1 flex-col bg-background">
      <BalanceHero
        name={session.user.name ?? session.user.email ?? ""}
        netWorth={netWorth}
        transactions={chartTransactions}
      />

      <main className="mx-auto flex w-[85%] flex-1 flex-col gap-20 pb-20 pt-4">
        <div className="flex flex-wrap items-center gap-3">
          <PlaidLinkButton />
          {canSync && <SyncButton />}
          {lastSyncedAt && (
            <p className="text-sm text-zinc-500">Last synced {dateTime(lastSyncedAt)}</p>
          )}
        </div>

        <section>
          <h2 className={`mb-4 ${SECTION_TITLE}`}>Recent Expenses</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-zinc-500">
              {hasLinkedBank
                ? "No transactions yet — try syncing."
                : "Link a bank account to see transactions."}
            </p>
          ) : (
            <div className="grid items-start gap-10 md:grid-cols-[9fr_4fr]">
            <div>
              <table className="w-full text-base">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500">
                    <th className="px-3 py-3 font-medium">Name</th>
                    <th className="px-3 py-3 font-medium">Date</th>
                    <th className="px-3 py-3 font-medium">Category</th>
                    <th className="px-3 py-3 text-right font-medium">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((t) => (
                    <tr key={t.id} className="border-b border-zinc-100 last:border-0">
                      <td className="px-3 py-3 font-medium text-zinc-900">
                        {t.merchantName ?? t.name}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-zinc-500">{longDate(t.date)}</td>
                      <td className="px-3 py-3 capitalize text-zinc-500">
                        {categoryLabel(t, budget.index).name}
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-zinc-900">
                        {currency.format(Number(t.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <SpendingInsightCard comparison={weekly} />
            </div>
          )}
        </section>

        {bubbles.length > 0 && (
          <section className="flex flex-col gap-6">
            <p className="max-w-6xl text-2xl font-bold leading-relaxed text-zinc-900">
              {overspending.length > 0 && (
                <>
                  You&apos;re way overspending on{" "}
                  {overspending.map((b, i) => (
                    <span key={b.category}>
                      <span className="text-over">{b.label.toLowerCase()}</span>
                      {i < overspending.length - 2 ? ", " : i === overspending.length - 2 ? ", and " : ""}
                    </span>
                  ))}
                  .{" "}
                </>
              )}
              {saving.length > 0 && (
                <>
                  {overspending.length > 0 ? "But, you're" : "You're"} saving well on{" "}
                  {saving.map((b, i) => (
                    <span key={b.category}>
                      <span className="text-under">{b.label.toLowerCase()}</span>
                      {i < saving.length - 2 ? ", " : i === saving.length - 2 ? ", and " : ""}
                    </span>
                  ))}
                  !
                </>
              )}
            </p>
            <CategoryBubbles bubbles={bubbles} />
          </section>
        )}

        {comparison.length > 0 && (
          <section>
            <CategoryComparisonChart rows={comparison} />
          </section>
        )}

        {hasLinkedBank && (
          <section>
            {budgetGroups ? (
              <BudgetCard groups={budgetGroups} />
            ) : (
              <>
                <h2 className={`mb-4 ${SECTION_TITLE}`}>Budget</h2>
                <BudgetSetup suggestedIncome={suggestedIncome} />
              </>
            )}
          </section>
        )}

        {budgetGroups && (
          <ProjectedMonth
            months={upcoming.months}
            everyday={upcoming.everyday}
            todayIso={todayIso}
            categories={categories}
          />
        )}

        {hasLinkedBank && (
          <section>
            <h2 className={`mb-4 ${SECTION_TITLE}`}>
              This Month&apos;s Spending
            </h2>
            <SpendingTable rows={monthRows} monthHref={`/month/${thisMonthKey}`} credits={credits} categories={categories} />
          </section>
        )}

        {pastMonths.length > 0 && (
          <section id="past-months" className="scroll-mt-8">
            <h2 className={`mb-6 ${SECTION_TITLE}`}>Past Spending Summaries</h2>
            <PastMonths months={pastMonths} />
          </section>
        )}

        <section id="accounts" className="scroll-mt-8">
          <h2 className="mb-1 text-2xl font-bold text-thyme-900">Accounts</h2>
          <p className="mb-3 text-sm text-zinc-500">
            Untick an account to leave its transactions out of budgets and spending totals. Its
            balance still counts toward your net worth.
          </p>
          {bankAccounts.length === 0 ? (
            <p className="text-sm text-zinc-500">No accounts linked yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {bankAccounts.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between rounded-xl bg-surface px-4 py-3 shadow-sm"
                >
                  <div>
                    <p className="text-sm font-medium text-zinc-900">{a.name}</p>
                    <p className="text-xs text-zinc-500">
                      {a.subtype ?? a.type}
                      {a.mask ? ` ••${a.mask}` : ""}
                      {!a.isShared && " · no longer connected, not in net worth"}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <AccountToggle id={a.id} included={a.includedInBudget} />
                    <p className="text-sm font-semibold text-zinc-900">
                      {a.currentBalance != null ? currency.format(Number(a.currentBalance)) : "—"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {plaidBanks.length > 0 && (
            <div className="mt-6 flex flex-col gap-3">
              {plaidBanks.map((b) => {
                const bank = b.institutionName ?? "Your bank";
                const connected = b.accessToken !== DISCONNECTED;
                return (
                  <div key={b.id} className="flex flex-wrap items-center gap-3">
                    <div className="mr-auto">
                      <p className="text-sm font-bold text-zinc-900">
                        {bank}
                        {!connected && (
                          <span className="ml-2 font-normal text-zinc-500">Disconnected</span>
                        )}
                      </p>
                      {/* Tells two logins at the same bank apart */}
                      <p className="text-xs text-zinc-500">
                        {bankAccounts
                          .filter((a) => a.plaidItemId === b.id && a.mask)
                          .map((a) => `••${a.mask}`)
                          .join(", ")}
                      </p>
                    </div>
                    {connected && (
                      <PlaidLinkButton
                        itemId={b.id}
                        chooseAccounts
                        label="Add or remove accounts"
                        variant="quiet"
                        size="sm"
                      />
                    )}
                    <DisconnectBank itemId={b.id} bank={bank} connected={connected} />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
    </CategoryModalProvider>
    </AppShell>
  );
}
