import { merchantKey } from "./refunds";

type Named = { name: string; merchantName: string | null };

/** The user's own filing choices, which beat Plaid's category. */
export type CategoryRules = {
  /** Store key -> category id. */
  byMerchant: Record<string, string>;
  /** Category id -> Plaid's broad category; null for ones the user made. */
  primaries: Record<string, string | null>;
};

export const NO_RULES: CategoryRules = { byMerchant: {}, primaries: {} };

/**
 * Identifies a store across transactions. Without a clean merchant name from
 * Plaid, words holding digits are dropped, since bank descriptions carry store
 * and reference numbers that change every time.
 */
export function merchantKeyFor(t: Named): string {
  if (t.merchantName) return merchantKey(t.merchantName);
  return merchantKey(t.name.replace(/\S*\d\S*/g, " ")) || merchantKey(t.name);
}

/**
 * The category the user chose: for this transaction alone if they did that,
 * otherwise for its store. Null leaves it to Plaid's category.
 */
export function chosenCategory(
  t: Named & { categoryId: string | null },
  byMerchant: CategoryRules["byMerchant"]
): { id: string; from: "transaction" | "store" } | null {
  if (t.categoryId) return { id: t.categoryId, from: "transaction" };
  const key = merchantKeyFor(t);
  return Object.hasOwn(byMerchant, key) ? { id: byMerchant[key], from: "store" } : null;
}
