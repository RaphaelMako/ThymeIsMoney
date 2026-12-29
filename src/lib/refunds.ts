import { groupForPlaidCategory } from "./budget";
import { round2 } from "./categories";
import { currency } from "./format";

/** How long after a purchase a refund is still matched to it. */
const MATCH_WINDOW_DAYS = 180;

type Amount = { amount: unknown };

/**
 * Money back from a merchant. Plaid gives a refund the category of the
 * purchase with a negative amount, so any incoming amount in a spending
 * category is one. Income, transfers and debt payments are not.
 */
export function isRefund(t: Amount & { plaidCategoryPrimary: string | null }): boolean {
  if (Number(t.amount) >= 0 || t.plaidCategoryPrimary === "LOAN_PAYMENTS") return false;
  const group = groupForPlaidCategory(t.plaidCategoryPrimary);
  return group === "NEEDS" || group === "WANTS";
}

/** The part of a deposit or refund not yet linked to an expense. */
export function unusedCredit(t: Amount & { offsetsAsCredit: Amount[] }): number {
  const used = t.offsetsAsCredit.reduce((sum, o) => sum + Number(o.amount), 0);
  return round2(Math.max(-Number(t.amount) - used, 0));
}

/** Deposits and refunds that can still be linked to an expense by hand. */
export function buildCreditOptions(
  transactions: (Amount & {
    id: string;
    name: string;
    merchantName: string | null;
    date: Date;
    offsetsAsCredit: Amount[];
  })[]
): { id: string; amount: number; label: string }[] {
  return transactions.flatMap((t) => {
    const amount = unusedCredit(t);
    if (amount <= 0) return [];
    const date = t.date.toISOString().slice(0, 10);
    return [
      { id: t.id, amount, label: `${t.merchantName ?? t.name} · ${currency.format(amount)} · ${date}` },
    ];
  });
}

export type Matchable = {
  id: string;
  accountId: string;
  merchant: string;
  /** YYYY-MM-DD */
  date: string;
  /** Always positive: the refund, or what's left of the purchase. */
  amount: number;
};

export const merchantKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Pair refunds with the purchase they reverse: same account, same merchant,
 * bought in the 180 days before. An equal amount wins, newest first. A partial
 * refund is only paired when a single purchase fits; a wrong guess would
 * change the wrong month, so anything ambiguous is left for the user.
 */
export function matchRefunds(
  refunds: Matchable[],
  purchases: Matchable[]
): { refundId: string; purchaseId: string; amount: number }[] {
  const left = new Map(purchases.map((p) => [p.id, p.amount]));
  const matches: { refundId: string; purchaseId: string; amount: number }[] = [];

  const candidatesFor = (r: Matchable) => {
    const from = new Date(`${r.date}T00:00:00Z`);
    from.setUTCDate(from.getUTCDate() - MATCH_WINDOW_DAYS);
    const earliest = from.toISOString().slice(0, 10);
    const merchant = merchantKey(r.merchant);
    if (!merchant) return [];
    return purchases
      .filter(
        (p) =>
          p.accountId === r.accountId &&
          merchantKey(p.merchant) === merchant &&
          p.date <= r.date &&
          p.date >= earliest &&
          left.get(p.id)! >= r.amount
      )
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  };
  const pair = (r: Matchable, p: Matchable) => {
    left.set(p.id, round2(left.get(p.id)! - r.amount));
    matches.push({ refundId: r.id, purchaseId: p.id, amount: r.amount });
  };

  // Equal amounts first, so a partial refund can't claim a purchase that
  // another refund reverses exactly
  const ordered = [...refunds].sort((a, b) => (a.date < b.date ? -1 : 1));
  const partial: Matchable[] = [];
  for (const r of ordered) {
    const exact = candidatesFor(r).find((p) => left.get(p.id) === r.amount);
    if (exact) pair(r, exact);
    else partial.push(r);
  }
  for (const r of partial) {
    const candidates = candidatesFor(r);
    if (candidates.length === 1) pair(r, candidates[0]);
  }
  return matches;
}
