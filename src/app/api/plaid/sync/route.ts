import { NextResponse } from "next/server";
import type { BankAccount, PlaidItem } from "@prisma/client";
import {
  TransactionsUpdateStatus,
  type AccountBase,
  type RemovedTransaction,
  type Transaction as PlaidTransaction,
} from "plaid";
import { plaidClient, plaidErrorCode, plaidErrorSummary } from "@/lib/plaid";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { DISCONNECTED, saveAccounts } from "@/lib/bankAccounts";
import { linkRefunds } from "@/lib/spending";
import { needsReconnect, type BankProblem } from "@/lib/bankProblems";
import { decryptToken, encryptToken, isEncrypted } from "@/lib/tokenCrypto";

/** Automatic syncs leave this long between attempts; Plaid updates a few times a day. */
const AUTO_INTERVAL_MS = 60 * 60 * 1000;
/** Manual syncs only need to avoid overlapping one that just started. */
const MANUAL_INTERVAL_MS = 10 * 1000;

/** Claim an item for syncing. False when another sync ran too recently. */
async function claim(itemId: string, intervalMs: number): Promise<boolean> {
  const { count } = await db.plaidItem.updateMany({
    where: {
      id: itemId,
      OR: [
        { lastSyncAttemptAt: null },
        { lastSyncAttemptAt: { lt: new Date(Date.now() - intervalMs) } },
      ],
    },
    data: { lastSyncAttemptAt: new Date() },
  });
  return count > 0;
}

const MUTATED = "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION";

/**
 * Every change since `start`. If Plaid's data changes between pages, which is
 * common while a new bank's history loads, the pages no longer line up and
 * Plaid requires starting again from the original cursor.
 */
async function fetchUpdates(accessToken: string, start: string | undefined) {
  for (let attempt = 1; ; attempt++) {
    let cursor = start;
    const added: PlaidTransaction[] = [];
    const modified: PlaidTransaction[] = [];
    const removed: RemovedTransaction[] = [];
    const accounts: AccountBase[] = [];
    try {
      for (;;) {
        const { data } = await plaidClient.transactionsSync({
          access_token: accessToken,
          cursor,
          count: 500,
        });
        added.push(...data.added);
        modified.push(...data.modified);
        removed.push(...data.removed);
        accounts.push(...data.accounts);
        cursor = data.next_cursor;
        if (!data.has_more) {
          const historyComplete =
            data.transactions_update_status === TransactionsUpdateStatus.HistoricalUpdateComplete;
          return { added, modified, removed, accounts, cursor, historyComplete };
        }
      }
    } catch (error) {
      if (plaidErrorCode(error) !== MUTATED || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

async function syncItem(userId: string, item: PlaidItem & { bankAccounts: BankAccount[] }) {
  const accessToken = decryptToken(item.accessToken);
  let updates = await fetchUpdates(accessToken, item.nextCursor ?? undefined);

  // Accounts first, so no transaction arrives for an account Thyme doesn't have
  const { data: shared } = await plaidClient.accountsGet({ access_token: accessToken });
  const known = new Set(item.bankAccounts.map((a) => a.plaidAccountId));
  const accountIdMap = await saveAccounts(item.id, shared.accounts, updates.accounts);

  // An account that's new to Thyme may have had transactions skipped by earlier
  // syncs, and Plaid won't resend them past the saved cursor. Read it all again.
  if (item.nextCursor && [...accountIdMap.keys()].some((id) => !known.has(id))) {
    const full = await fetchUpdates(accessToken, undefined);
    updates = { ...full, removed: [...updates.removed, ...full.removed] };
  }
  const { added, modified, removed, cursor, historyComplete } = updates;

  const upsertData = (txn: PlaidTransaction) => ({
    name: txn.name,
    merchantName: txn.merchant_name ?? null,
    amount: txn.amount,
    isoCurrencyCode: txn.iso_currency_code,
    date: new Date(txn.date),
    pending: txn.pending,
    plaidCategoryPrimary: txn.personal_finance_category?.primary ?? null,
    plaidCategoryDetail: txn.personal_finance_category?.detailed ?? null,
  });

  for (const txn of [...added, ...modified]) {
    const bankAccountId = accountIdMap.get(txn.account_id);
    if (!bankAccountId) continue;

    // A posted transaction replaces its pending one under a new id, so a
    // category the user picked for it has to be carried across
    const pending = txn.pending_transaction_id
      ? await db.transaction.findFirst({
          where: { plaidTransactionId: txn.pending_transaction_id, userId },
          select: { categoryId: true, categorySource: true },
        })
      : null;

    await db.transaction.upsert({
      where: { plaidTransactionId: txn.transaction_id },
      update: upsertData(txn),
      create: {
        plaidTransactionId: txn.transaction_id,
        bankAccountId,
        userId,
        ...upsertData(txn),
        ...pending,
      },
    });
  }

  if (removed.length > 0) {
    await db.transaction.deleteMany({
      where: { plaidTransactionId: { in: removed.map((r) => r.transaction_id) } },
    });
  }

  await db.plaidItem.update({
    where: { id: item.id },
    data: {
      nextCursor: cursor,
      lastSyncedAt: new Date(),
      syncError: null,
      // Tokens saved before encryption existed are upgraded here
      ...(isEncrypted(item.accessToken) ? {} : { accessToken: encryptToken(accessToken) }),
      // Plaid is still gathering older history, so let the next check in early
      ...(historyComplete ? {} : { lastSyncAttemptAt: null }),
    },
  });

  return { added: added.length, modified: modified.length, removed: removed.length };
}

/** Sync every linked bank. `?auto=1` skips banks synced within the last hour. */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const auto = new URL(req.url).searchParams.get("auto") === "1";

  try {
    const items = await db.plaidItem.findMany({
      // The fixture importer's stand-in item has no bank behind it
      where: {
        userId,
        accessToken: { not: DISCONNECTED },
        NOT: { plaidItemId: { startsWith: "local-fixture" } },
      },
      include: { bankAccounts: true },
    });
    if (items.length === 0 && !auto) {
      return NextResponse.json({ error: "No linked bank account." }, { status: 404 });
    }

    const totals = { added: 0, modified: 0, removed: 0, synced: 0, failed: 0 };
    for (const item of items) {
      if (!(await claim(item.id, auto ? AUTO_INTERVAL_MS : MANUAL_INTERVAL_MS))) continue;
      // One bank failing shouldn't stop the others
      try {
        const result = await syncItem(userId, item);
        totals.added += result.added;
        totals.modified += result.modified;
        totals.removed += result.removed;
        totals.synced += 1;
      } catch (error) {
        console.error(`Error syncing item ${item.id}:`, plaidErrorSummary(error));
        totals.failed += 1;
        const code = plaidErrorCode(error) ?? "UNKNOWN";
        // Matches nothing if the bank was disconnected in the meantime
        await db.plaidItem.updateMany({
          where: { id: item.id, accessToken: { not: DISCONNECTED } },
          data: {
            syncError: code,
            // Passing problems can retry at the next check. An expired bank
            // login can't fix itself, so that one waits out the full interval.
            ...(needsReconnect(code) ? {} : { lastSyncAttemptAt: null }),
          },
        });
      }
    }

    if (totals.synced > 0) await linkRefunds(userId);

    // Reported even when nothing was due, so a reload still shows the problem
    const failing = await db.plaidItem.findMany({
      where: { userId, syncError: { not: null } },
      select: { id: true, institutionName: true, syncError: true },
    });
    const problems: BankProblem[] = failing.map((item) => ({
      itemId: item.id,
      bank: item.institutionName ?? "One of your banks",
      reconnect: needsReconnect(item.syncError),
    }));
    return NextResponse.json({ ...totals, problems });
  } catch (error) {
    console.error("Error syncing transactions:", plaidErrorSummary(error));
    return NextResponse.json({ error: "Failed to sync transactions." }, { status: 500 });
  }
}
