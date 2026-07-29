import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";

/** Include or exclude an account from budgets and spending totals. */
export async function PATCH(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { id, includedInBudget } = (await req.json()) as Record<string, unknown>;
    if (typeof id !== "string" || typeof includedInBudget !== "boolean") {
      return NextResponse.json({ error: "An id and a flag are required." }, { status: 400 });
    }

    const account = await db.bankAccount.findFirst({
      where: { id, plaidItem: { userId } },
    });
    if (!account) return NextResponse.json({ error: "Not found." }, { status: 404 });

    await db.bankAccount.update({ where: { id }, data: { includedInBudget } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error updating account:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
