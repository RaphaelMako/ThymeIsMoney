import type { Transaction } from "@prisma/client";
import type { SpendingRow } from "@/components/SpendingTable";
import type { SpendingEntry } from "./spending";
import { chosenCategory } from "./categoryRules";
import { categoryPath, type CategoryIndex } from "./budgetPage";
import { isSpend, prettyCategory } from "./insights";
import { currency, longDate } from "./format";
import { isRefund, unusedCredit } from "./refunds";

type TxnWithAttachments = Transaction & {
  _count: { attachments: number };
  offsetsAsCredit: { amount: unknown }[];
  offsetsAsExpense: { id: string; amount: unknown; automatic: boolean; credit: { name: string; date: Date } }[];
};

/** The user's own category, or Plaid's broad one for money that isn't budgeted. */
export function categoryLabel(
  t: Pick<
    Transaction,
    "name" | "merchantName" | "categoryId" | "plaidCategoryPrimary" | "plaidCategoryDetail"
  >,
  index: CategoryIndex
): { id: string | null; name: string; chosenFor: "transaction" | "store" | null } {
  const chosen = chosenCategory(t, index.byMerchant);
  const [id] = categoryPath(index, t.plaidCategoryDetail, chosen?.id ?? null);
  if (id) return { id, name: index.names[id], chosenFor: chosen?.from ?? null };
  return {
    id: null,
    chosenFor: null, name: t.plaidCategoryPrimary ? prettyCategory(t.plaidCategoryPrimary) : "—",
  };
}

/**
 * Rows for one month's spending table, with each row's share of that month's
 * spend. The total comes from `loadSpending`, so it matches the budget page.
 */
export function buildSpendingRows(
  transactions: TxnWithAttachments[],
  spending: SpendingEntry[],
  monthKey: string,
  index: CategoryIndex
): { rows: SpendingRow[]; totalSpend: number } {
  const monthTxns = transactions.filter(
    (t) =>
      t.date.toISOString().slice(0, 7) === monthKey &&
      // A linked refund already shows on the purchase it belongs to
      (Number(t.amount) > 0 || (isRefund(t) && unusedCredit(t) > 0))
  );

  /** What the row adds to the month: purchases net of money back, refunds negative. */
  const netAmount = (t: TxnWithAttachments) => {
    if (Number(t.amount) < 0) return -unusedCredit(t);
    const back = t.offsetsAsExpense.reduce((s, o) => s + Number(o.amount), 0);
    return Math.max(Number(t.amount) - back, 0);
  };

  // A card payment whose purchases are already counted has no entry here
  const counted = new Map(spending.map((e) => [e.id, e]));

  const asSpendTxn = (t: TxnWithAttachments) => ({
    date: t.date.toISOString().slice(0, 10),
    amount: netAmount(t),
    category: (counted.get(t.id) ?? { primary: t.plaidCategoryPrimary }).primary,
  });

  const totalSpend = spending.reduce(
    (sum, e) =>
      e.date.startsWith(monthKey) && isSpend({ ...e, category: e.primary }) ? sum + e.amount : sum,
    0
  );

  const rows = monthTxns.map((t) => {
    const gross = Number(t.amount);
    const offsets = t.offsetsAsExpense.map((o) => ({
      id: o.id,
      amount: Number(o.amount),
      label: `${o.automatic ? "Refund · " : ""}${o.credit.name} · ${o.credit.date.toISOString().slice(0, 10)}`,
    }));
    const offsetTotal = offsets.reduce((s, o) => s + o.amount, 0);
    // What the expense actually cost you once repayments and refunds are taken off
    const amount = netAmount(t);
    const spend = isSpend(asSpendTxn(t));
    const category = categoryLabel(t, index);
    return {
      id: t.id,
      isRefund: gross < 0,
      name: t.merchantName ?? t.name,
      date: longDate(t.date),
      category: category.name,
      categoryKey: category.id,
      chosenFor: category.chosenFor,
      canRecategorize: counted.has(t.id),
      cost: currency.format(amount),
      grossCost: offsetTotal > 0 ? currency.format(gross) : null,
      offsets,
      description: t.description,
      receipts: t._count.attachments,
      percentOfMonthly:
        spend && amount > 0 && totalSpend > 0 ? Math.round((amount / totalSpend) * 1000) / 10 : null,
    };
  });

  return { rows, totalSpend };
}
