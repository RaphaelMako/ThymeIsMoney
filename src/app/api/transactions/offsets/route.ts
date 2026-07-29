import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * Attach an incoming deposit to the expense it repays. The expense's effective
 * cost — and therefore its category's spend — drops by the offset amount.
 */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { creditTransactionId, expenseTransactionId, amount, note } = (await req.json()) as Record<
      string,
      unknown
    >;
    if (typeof creditTransactionId !== "string" || typeof expenseTransactionId !== "string") {
      return NextResponse.json({ error: "Both transactions are required." }, { status: 400 });
    }
    if (creditTransactionId === expenseTransactionId) {
      return NextResponse.json({ error: "A transaction can't offset itself." }, { status: 400 });
    }

    const [credit, expense] = await Promise.all([
      db.transaction.findFirst({ where: { id: creditTransactionId, userId } }),
      db.transaction.findFirst({ where: { id: expenseTransactionId, userId } }),
    ]);
    if (!credit || !expense) {
      return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
    }
    if (Number(credit.amount) >= 0) {
      return NextResponse.json({ error: "That isn't an incoming amount." }, { status: 400 });
    }
    if (Number(expense.amount) <= 0) {
      return NextResponse.json({ error: "That isn't an expense." }, { status: 400 });
    }

    // Default to the whole deposit, but never more than it or the expense
    const credited = Math.abs(Number(credit.amount));
    const requested = amount === undefined ? credited : Number(amount);
    if (!Number.isFinite(requested) || requested <= 0) {
      return NextResponse.json({ error: "Invalid amount." }, { status: 400 });
    }
    const applied = Math.min(requested, credited, Number(expense.amount));

    const offset = await db.transactionOffset.upsert({
      where: {
        creditTransactionId_expenseTransactionId: { creditTransactionId, expenseTransactionId },
      },
      update: { amount: applied, note: typeof note === "string" ? note : null },
      create: {
        userId,
        creditTransactionId,
        expenseTransactionId,
        amount: applied,
        note: typeof note === "string" ? note : null,
      },
    });

    return NextResponse.json({ id: offset.id, amount: applied }, { status: 201 });
  } catch (error) {
    console.error("Error creating offset:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "An id is required." }, { status: 400 });

    const offset = await db.transactionOffset.findFirst({ where: { id, userId } });
    if (!offset) return NextResponse.json({ error: "Not found." }, { status: 404 });

    await db.transactionOffset.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting offset:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
