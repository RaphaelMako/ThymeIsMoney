import type { AccountBase } from "plaid";
import { db } from "./db";

/** Replaces a bank's access token once it's disconnected but its history is kept. */
export const DISCONNECTED = "";

/**
 * Save a bank's accounts, adding any that are new, and return Plaid account id
 * -> our id. `shared` is the full list the bank shares now; accounts missing
 * from it are marked as no longer shared. `mentioned` are accounts that came
 * attached to transactions, which can include ones since closed.
 */
export async function saveAccounts(
  itemId: string,
  shared: AccountBase[],
  mentioned: AccountBase[] = []
): Promise<Map<string, string>> {
  const sharedIds = new Set(shared.map((a) => a.account_id));
  // `shared` goes last: its balances are the current ones
  const accounts = new Map([...mentioned, ...shared].map((a) => [a.account_id, a]));

  const ids = new Map<string, string>();
  for (const [plaidAccountId, a] of accounts) {
    const details = {
      name: a.name,
      officialName: a.official_name,
      mask: a.mask,
      type: a.type,
      subtype: a.subtype,
      currentBalance: a.balances.current,
      availableBalance: a.balances.available,
      isoCurrencyCode: a.balances.iso_currency_code,
      isShared: sharedIds.has(plaidAccountId),
    };
    const saved = await db.bankAccount.upsert({
      where: { plaidAccountId },
      update: details,
      create: { plaidItemId: itemId, plaidAccountId, ...details },
    });
    ids.set(plaidAccountId, saved.id);
  }

  await db.bankAccount.updateMany({
    where: {
      plaidItemId: itemId,
      plaidAccountId: { notIn: [...sharedIds] },
      // Imported demo accounts hang off a real bank but were never Plaid's
      NOT: { plaidAccountId: { startsWith: "fixture-" } },
    },
    data: { isShared: false },
  });
  return ids;
}
