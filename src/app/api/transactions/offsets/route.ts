import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { round2 } from "@/lib/categories";

/**
 * Attach an incoming deposit or refund to the expense it pays back. The expense's effective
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

    const [credit, expense, related] = await Promise.all([
      db.transaction.findFirst({ where: { id: creditTransactionId, userId } }),
      db.transaction.findFirst({ where: { id: expenseTransactionId, userId } }),
      db.transactionOffset.findMany({
        where: { userId, OR: [{ creditTransactionId }, { expenseTransactionId }] },
      }),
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

    // Default to what's left of the deposit, but never more than that or than
    // what's left of the expense, counting their links to other transactions
    const usedElsewhere = (key: "creditTransactionId" | "expenseTransactionId", id: string) =>
      related
        .filter(
          (o) =>
            o[key] === id &&
            !(
              o.creditTransactionId === creditTransactionId &&
              o.expenseTransactionId === expenseTransactionId
            )
        )
        .reduce((sum, o) => sum + Number(o.amount), 0);
    const credited = round2(
      Math.abs(Number(credit.amount)) - usedElsewhere("creditTransactionId", credit.id)
    );
    const outstanding = round2(
      Number(expense.amount) - usedElsewhere("expenseTransactionId", expense.id)
    );
    if (credited <= 0 || outstanding <= 0) {
      return NextResponse.json({ error: "That amount is already linked in full." }, { status: 400 });
    }
    const requested = amount === undefined ? credited : Number(amount);
    if (!Number.isFinite(requested) || requested <= 0) {
      return NextResponse.json({ error: "Invalid amount." }, { status: 400 });
    }
    const applied = Math.min(requested, credited, outstanding);

    const offset = await db.transactionOffset.upsert({
      where: {
        creditTransactionId_expenseTransactionId: { creditTransactionId, expenseTransactionId },
      },
      update: { amount: applied, automatic: false, note: typeof note === "string" ? note : null },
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

    // Remember the choice, or the next sync would link the refund straight back
    await db.$transaction([
      db.transactionOffset.delete({ where: { id } }),
      db.transaction.update({
        where: { id: offset.creditTransactionId },
        data: { refundLinkDismissed: true },
      }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting offset:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
