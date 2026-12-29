import { cache } from "react";
import { db } from "./db";
import { budgetedTransactionsWhere } from "./budgetScope";
import { round2 } from "./categories";
import { NO_RULES, chosenCategory, merchantKeyFor, type CategoryRules } from "./categoryRules";
import { isRefund, matchRefunds, unusedCredit } from "./refunds";

const CARD_PAYMENT = "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT";

export type SpendingEntry = {
  id: string;
  name: string;
  /** YYYY-MM-DD */
  date: string;
  /** Net of repayments and refunds. Negative for a refund with no linked purchase. */
  amount: number;
  /** The full price before any money back; negative for a refund. */
  gross: number;
  merchantKey: string;
  isRefund: boolean;
  /** The category the user chose, for this transaction or its store. */
  categoryId: string | null;
  /** Plaid's broad category, or the chosen category's. */
  primary: string | null;
  detail: string | null;
};

/** The parts of a transaction that decide what it adds to spending. */
export type SpendingInput = {
  id: string;
  name: string;
  merchantName: string | null;
  amount: unknown;
  date: Date;
  categoryId: string | null;
  plaidCategoryPrimary: string | null;
  plaidCategoryDetail: string | null;
  offsetsAsExpense: { amount: unknown }[];
  offsetsAsCredit: { amount: unknown }[];
};

/**
 * Turn raw transactions into what was actually spent:
 *
 * - Paying off a credit card is skipped when a card is in the budget, because
 *   the card's own purchases are already counted. With no card in the budget,
 *   the payment is the only record of that spending, so it stays.
 * - Repayments and linked refunds come off the purchase they belong to.
 * - Other refunds come off their category in the month they arrive, down to
 *   zero for that category and month.
 */
export function netSpending(
  transactions: SpendingInput[],
  cardInBudget: boolean,
  rules: CategoryRules = NO_RULES
): SpendingEntry[] {
  const entries: SpendingEntry[] = [];
  const spent = new Map<string, number>();
  const bucket = (e: SpendingEntry) => `${e.categoryId ?? e.detail ?? e.primary}|${e.date.slice(0, 7)}`;

  for (const t of transactions) {
    if (cardInBudget && t.plaidCategoryDetail === CARD_PAYMENT) continue;
    const refund = isRefund(t);
    if (Number(t.amount) <= 0 && !refund) continue;

    const back = t.offsetsAsExpense.reduce((sum, o) => sum + Number(o.amount), 0);
    const amount = refund ? -unusedCredit(t) : round2(Math.max(Number(t.amount) - back, 0));
    if (refund && amount === 0) continue;

    const chosen = chosenCategory(t, rules.byMerchant)?.id ?? null;
    const entry = {
      id: t.id,
      name: t.merchantName ?? t.name,
      date: t.date.toISOString().slice(0, 10),
      amount,
      gross: Number(t.amount),
      merchantKey: merchantKeyFor(t),
      isRefund: refund,
      categoryId: chosen,
      primary: chosen ? (rules.primaries[chosen] ?? null) : t.plaidCategoryPrimary,
      detail: t.plaidCategoryDetail,
    };
    entries.push(entry);
    if (!refund) spent.set(bucket(entry), (spent.get(bucket(entry)) ?? 0) + amount);
  }

  return entries.flatMap((e) => {
    if (!e.isRefund) return [e];
    const available = spent.get(bucket(e)) ?? 0;
    const applied = round2(Math.min(-e.amount, available));
    if (applied <= 0) return [];
    spent.set(bucket(e), available - applied);
    return [{ ...e, amount: -applied }];
  });
}

/** Which stores and transactions the user has filed themselves. */
export const loadCategoryRules = cache(async (userId: string): Promise<CategoryRules> => {
  const [merchants, categories] = await Promise.all([
    db.merchantCategory.findMany({
      where: { userId },
      select: { merchantKey: true, categoryId: true },
    }),
    db.category.findMany({ where: { userId }, select: { id: true, plaidPrimary: true } }),
  ]);
  return {
    byMerchant: Object.fromEntries(merchants.map((m) => [m.merchantKey, m.categoryId])),
    primaries: Object.fromEntries(categories.map((c) => [c.id, c.plaidPrimary])),
  };
});

/**
 * Every entry that counts toward spending, newest first, from the accounts
 * included in the budget. All budget and spending figures should come from
 * here so they agree on what "spent" means. Cached for the length of one page
 * render, because several loaders on a page need it.
 */
export const loadSpending = cache(async (userId: string): Promise<SpendingEntry[]> => {
  const [rules, cards, transactions] = await Promise.all([
    loadCategoryRules(userId),
    db.bankAccount.count({
      where: { plaidItem: { userId }, type: "credit", includedInBudget: true },
    }),
    db.transaction.findMany({
      where: budgetedTransactionsWhere(userId),
      orderBy: { date: "desc" },
      select: {
        id: true,
        name: true,
        merchantName: true,
        amount: true,
        date: true,
        categoryId: true,
        plaidCategoryPrimary: true,
        plaidCategoryDetail: true,
        offsetsAsExpense: { select: { amount: true } },
        offsetsAsCredit: { select: { amount: true } },
      },
    }),
  ]);

  return netSpending(transactions, cards > 0, rules);
});

/** Link refunds that aren't linked yet to the purchases they reverse. */
export async function linkRefunds(userId: string): Promise<number> {
  const transactions = await db.transaction.findMany({
    // Pending rows are replaced when they post, which would drop the link
    where: { userId, pending: false },
    select: {
      id: true,
      bankAccountId: true,
      name: true,
      merchantName: true,
      amount: true,
      date: true,
      plaidCategoryPrimary: true,
      refundLinkDismissed: true,
      offsetsAsExpense: { select: { amount: true } },
      offsetsAsCredit: { select: { amount: true } },
    },
  });
  const toMatchable = (t: (typeof transactions)[number], amount: number) => ({
    id: t.id,
    accountId: t.bankAccountId,
    merchant: t.merchantName ?? t.name,
    date: t.date.toISOString().slice(0, 10),
    amount,
  });

  const refunds = transactions
    .filter((t) => isRefund(t) && !t.refundLinkDismissed && t.offsetsAsCredit.length === 0)
    .map((t) => toMatchable(t, unusedCredit(t)));
  if (refunds.length === 0) return 0;

  const purchases = transactions
    .filter((t) => Number(t.amount) > 0)
    .map((t) =>
      toMatchable(
        t,
        round2(Number(t.amount) - t.offsetsAsExpense.reduce((s, o) => s + Number(o.amount), 0))
      )
    )
    .filter((p) => p.amount > 0);

  const matches = matchRefunds(refunds, purchases);
  await db.transactionOffset.createMany({
    data: matches.map((m) => ({
      userId,
      creditTransactionId: m.refundId,
      expenseTransactionId: m.purchaseId,
      amount: m.amount,
      automatic: true,
    })),
    skipDuplicates: true,
  });
  return matches.length;
}
