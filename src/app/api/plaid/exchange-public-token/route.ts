import { NextResponse } from "next/server";
import { CountryCode } from "plaid";
import { plaidClient, plaidErrorSummary } from "@/lib/plaid";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveAccounts } from "@/lib/bankAccounts";
import { assertTokenKey, encryptToken } from "@/lib/tokenCrypto";

export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  try {
    const { public_token } = await req.json();
    if (typeof public_token !== "string") {
      return NextResponse.json({ error: "public_token is required." }, { status: 400 });
    }

    // Fail before Plaid creates the connection, not after
    assertTokenKey();

    const exchange = await plaidClient.itemPublicTokenExchange({ public_token });
    const { item_id: plaidItemId, access_token: accessToken } = exchange.data;

    const itemInfo = await plaidClient.itemGet({ access_token: accessToken });
    const institutionId = itemInfo.data.item.institution_id ?? null;
    let institutionName: string | null = null;
    if (institutionId) {
      try {
        const inst = await plaidClient.institutionsGetById({
          institution_id: institutionId,
          country_codes: [CountryCode.Us, CountryCode.Ca],
        });
        institutionName = inst.data.institution.name;
      } catch {
        // institution name is nice-to-have
      }
    }

    const storedToken = encryptToken(accessToken);
    const item = await db.plaidItem.upsert({
      where: { plaidItemId },
      update: { accessToken: storedToken, institutionId, institutionName },
      create: { userId, plaidItemId, accessToken: storedToken, institutionId, institutionName },
    });

    const accountsResponse = await plaidClient.accountsGet({ access_token: accessToken });
    await saveAccounts(item.id, accountsResponse.data.accounts);

    return NextResponse.json({ item_id: item.id });
  } catch (error) {
    console.error("Error exchanging public token:", plaidErrorSummary(error));
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
