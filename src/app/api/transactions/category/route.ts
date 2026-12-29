import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { merchantKeyFor } from "@/lib/categoryRules";
import { db } from "@/lib/db";

/**
 * File a transaction under one of the user's categories. With `remember`, the
 * choice covers every transaction from that store, past and future, except
 * ones filed individually.
 */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { transactionId, categoryId, remember } = (await req.json()) as Record<string, unknown>;
    if (typeof transactionId !== "string" || typeof categoryId !== "string") {
      return NextResponse.json({ error: "Choose a category first." }, { status: 400 });
    }

    const [transaction, category] = await Promise.all([
      db.transaction.findFirst({ where: { id: transactionId, userId } }),
      db.category.findFirst({ where: { id: categoryId, userId } }),
    ]);
    if (!transaction) {
      return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
    }
    if (!category) return NextResponse.json({ error: "Category not found." }, { status: 404 });

    const event = db.categorizationEvent.create({
      data: { transactionId, fromCategoryId: transaction.categoryId, toCategoryId: categoryId },
    });

    if (remember === true) {
      const merchantKey = merchantKeyFor(transaction);
      if (!merchantKey) {
        return NextResponse.json(
          { error: "This transaction has no store name to remember." },
          { status: 400 }
        );
      }
      await db.$transaction([
        db.merchantCategory.upsert({
          where: { userId_merchantKey: { userId, merchantKey } },
          update: { categoryId },
          create: { userId, merchantKey, categoryId },
        }),
        // The store's category covers this one now
        db.transaction.update({
          where: { id: transactionId },
          data: { categoryId: null, categorySource: "PLAID" },
        }),
        event,
      ]);
    } else {
      await db.$transaction([
        db.transaction.update({
          where: { id: transactionId },
          data: { categoryId, categorySource: "USER" },
        }),
        event,
      ]);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error changing a transaction's category:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}

/**
 * Undo a choice. A transaction filed on its own goes back to its store's
 * category; otherwise the store is forgotten and Plaid's category returns.
 */
export async function DELETE(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "An id is required." }, { status: 400 });

    const transaction = await db.transaction.findFirst({ where: { id, userId } });
    if (!transaction) return NextResponse.json({ error: "Not found." }, { status: 404 });

    if (transaction.categoryId) {
      await db.transaction.update({
        where: { id },
        data: { categoryId: null, categorySource: "PLAID" },
      });
    } else {
      await db.merchantCategory.deleteMany({
        where: { userId, merchantKey: merchantKeyFor(transaction) },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error resetting a transaction's category:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
