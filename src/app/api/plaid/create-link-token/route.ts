import { NextResponse } from "next/server";
import { CountryCode, Products } from "plaid";
import { plaidClient, plaidErrorSummary } from "@/lib/plaid";
import { DISCONNECTED } from "@/lib/bankAccounts";
import { db } from "@/lib/db";
import { decryptToken } from "@/lib/tokenCrypto";
import { getCurrentUserId } from "@/lib/auth";

/**
 * Start Plaid Link. With no body it links a new bank. With an `itemId` it opens
 * that bank's existing connection instead, either to sign in again or, with
 * `chooseAccounts`, to change which accounts it shares. The connection and its
 * access token stay the same, so nothing needs exchanging afterwards.
 */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    const { itemId, chooseAccounts } = (await req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const item =
      typeof itemId === "string" ? await db.plaidItem.findFirst({
            where: { id: itemId, userId, accessToken: { not: DISCONNECTED } },
          }) : null;
    if (itemId !== undefined && !item) {
      return NextResponse.json({ error: "Bank not found." }, { status: 404 });
    }

    const response = await plaidClient.linkTokenCreate({
      user: { client_user_id: userId },
      client_name: "Thyme",
      language: "en",
      country_codes: [CountryCode.Us, CountryCode.Ca],
      // Plaid rejects product settings when updating an existing connection
      ...(item
        ? {
            access_token: decryptToken(item.accessToken),
            update: { account_selection_enabled: chooseAccounts === true },
          }
        : {
            products: [Products.Transactions],
            // Fixed when the bank is linked and cannot be raised later, so ask
            // for Plaid's maximum (24 months). Banks may return less.
            transactions: { days_requested: 730 },
          }),
    });
    return NextResponse.json({ link_token: response.data.link_token });
  } catch (error) {
    console.error("Error creating link token:", plaidErrorSummary(error));
    return NextResponse.json({ error: "Failed to create link token." }, { status: 500 });
  }
}
