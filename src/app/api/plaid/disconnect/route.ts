import { NextResponse } from "next/server";
import { DISCONNECTED } from "@/lib/bankAccounts";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { plaidClient, plaidErrorCode, plaidErrorSummary } from "@/lib/plaid";
import { decryptToken } from "@/lib/tokenCrypto";

/**
 * End a bank's connection at Plaid, which also ends its monthly fee, and either
 * keep or delete what it brought in. Also deletes the history of a bank that
 * was disconnected earlier.
 */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { itemId, deleteHistory } = (await req.json()) as Record<string, unknown>;
    if (typeof itemId !== "string" || typeof deleteHistory !== "boolean") {
      return NextResponse.json({ error: "A bank and a choice are required." }, { status: 400 });
    }

    const item = await db.plaidItem.findFirst({
      where: { id: itemId, userId, NOT: { plaidItemId: { startsWith: "local-fixture" } } },
    });
    if (!item) return NextResponse.json({ error: "Bank not found." }, { status: 404 });

    // Plaid first: without its token, the connection could never be ended and
    // would go on being billed
    if (item.accessToken !== DISCONNECTED) {
      try {
        await plaidClient.itemRemove({ access_token: decryptToken(item.accessToken) });
      } catch (error) {
        // Already gone at Plaid, for example after an earlier try that stopped here
        if (plaidErrorCode(error) !== "ITEM_NOT_FOUND") {
          console.error("Error disconnecting bank:", plaidErrorSummary(error));
          return NextResponse.json(
            { error: "Plaid couldn't disconnect this bank, so nothing was changed. Try again." },
            { status: 502 }
          );
        }
      }
    }

    if (deleteHistory) {
      await db.plaidItem.delete({ where: { id: item.id } });
    } else {
      await db.$transaction([
        db.plaidItem.update({
          where: { id: item.id },
          data: { accessToken: DISCONNECTED, nextCursor: null, syncError: null },
        }),
        db.bankAccount.updateMany({ where: { plaidItemId: item.id }, data: { isShared: false } }),
      ]);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error disconnecting bank:", plaidErrorSummary(error));
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
