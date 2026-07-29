import type { Prisma } from "@prisma/client";

/**
 * Only transactions from accounts the user has opted into count toward
 * budgets and spending totals. Balances and the account list still show every
 * account — this narrows the *spending* view, not what you can see.
 *
 * Use this on every query that feeds a budget figure, so a single place
 * governs what "counts".
 */
export function budgetedTransactionsWhere(userId: string): Prisma.TransactionWhereInput {
  return { userId, bankAccount: { includedInBudget: true } };
}
