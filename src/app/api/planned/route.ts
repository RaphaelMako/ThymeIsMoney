import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { daysInMonth, nextMonth } from "@/lib/projection";

const MAX_AMOUNT = 1_000_000;

/** Add something the user expects to spend, this month or next. */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { name, amount, date, categoryId } = (await req.json()) as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
      return NextResponse.json({ error: "Give it a name." }, { status: 400 });
    }
    const value = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(value) || value <= 0 || value > MAX_AMOUNT) {
      return NextResponse.json({ error: "Enter an amount above zero." }, { status: 400 });
    }

    const today = new Date().toISOString().slice(0, 10);
    const lastMonth = nextMonth(today.slice(0, 7));
    const latest = `${lastMonth}-${daysInMonth(lastMonth)}`;
    const real =
      typeof date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number(date.slice(8)) >= 1 &&
      Number(date.slice(8)) <= daysInMonth(date.slice(0, 7));
    if (!real || date < today || date > latest) {
      return NextResponse.json(
        { error: "Choose a date between today and the end of next month." },
        { status: 400 }
      );
    }

    const category =
      typeof categoryId === "string"
        ? await db.category.findFirst({ where: { id: categoryId, userId } })
        : null;
    if (!category) return NextResponse.json({ error: "Choose a category." }, { status: 400 });

    const planned = await db.plannedExpense.create({
      data: {
        userId,
        categoryId: category.id,
        name: name.trim(),
        amount: value,
        date: new Date(`${date}T00:00:00Z`),
      },
    });
    return NextResponse.json({ id: planned.id }, { status: 201 });
  } catch (error) {
    console.error("Error adding a planned expense:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "An id is required." }, { status: 400 });
    const { count } = await db.plannedExpense.deleteMany({ where: { id, userId } });
    if (count === 0) return NextResponse.json({ error: "Not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error removing a planned expense:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
