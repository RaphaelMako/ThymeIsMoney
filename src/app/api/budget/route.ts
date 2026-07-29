import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { budgetedTransactionsWhere } from "@/lib/budgetScope";
import { ensureCategoriesSeeded, ensureProfileCoversCategories } from "@/lib/budgetPage";

function readSplit(body: Record<string, unknown>) {
  const needs = Number(body.needsPct ?? 0.5);
  const wants = Number(body.wantsPct ?? 0.3);
  const savings = Number(body.savingsPct ?? 0.2);
  const all = [needs, wants, savings];
  if (all.some((v) => !Number.isFinite(v) || v < 0)) return null;
  const sum = needs + wants + savings;
  if (Math.abs(sum - 1) > 0.005) return null;
  return { needs, wants, savings };
}

/** Create or replace the active budget, distributing each group by history. */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const income = Number(body.monthlyIncome);
    if (!Number.isFinite(income) || income <= 0) {
      return NextResponse.json({ error: "A positive monthly income is required." }, { status: 400 });
    }
    const split = readSplit(body);
    if (!split) {
      return NextResponse.json({ error: "Split percentages must add up to 100%." }, { status: 400 });
    }

    await ensureCategoriesSeeded(userId);

    // A new budget starts blank: every category sits in OTHER until the user
    // places it, either on the setup screen or in the breakdown.
    const existing = await db.budgetProfile.findFirst({ where: { userId, isActive: true } });
    let profileId: string;

    if (existing) {
      await db.budgetProfile.update({
        where: { id: existing.id },
        data: {
          monthlyIncome: income,
          needsPct: split.needs,
          wantsPct: split.wants,
          savingsPct: split.savings,
        },
      });
      profileId = existing.id;
    } else {
      const created = await db.budgetProfile.create({
        data: {
          userId,
          name: "My budget",
          type: "FIFTY_THIRTY_TWENTY",
          monthlyIncome: income,
          needsPct: split.needs,
          wantsPct: split.wants,
          savingsPct: split.savings,
          isActive: true,
        },
      });
      profileId = created.id;
    }

    await ensureProfileCoversCategories(userId, profileId);
    return NextResponse.json({ id: profileId }, { status: 201 });
  } catch (error) {
    console.error("Error creating budget:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}

/** Update income and/or the group split on the active profile, in place. */
export async function PATCH(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const profile = await db.budgetProfile.findFirst({ where: { userId, isActive: true } });
    if (!profile) return NextResponse.json({ error: "No active budget." }, { status: 404 });

    const data: Record<string, number> = {};
    if (body.monthlyIncome !== undefined) {
      const income = Number(body.monthlyIncome);
      if (!Number.isFinite(income) || income <= 0) {
        return NextResponse.json({ error: "Invalid income." }, { status: 400 });
      }
      data.monthlyIncome = income;
    }
    if (typeof body.windfallTarget === "string") {
      const target = body.windfallTarget;
      if (!["SAVINGS", "NEEDS", "WANTS", "CATEGORY"].includes(target)) {
        return NextResponse.json({ error: "Invalid windfall target." }, { status: 400 });
      }
      await db.budgetProfile.update({
        where: { id: profile.id },
        data: {
          windfallTarget: target as "SAVINGS",
          windfallCategoryId:
            target === "CATEGORY" && typeof body.windfallCategoryId === "string"
              ? body.windfallCategoryId
              : null,
        },
      });
    }
    if (body.needsPct !== undefined || body.wantsPct !== undefined) {
      const split = readSplit(body);
      if (!split) {
        return NextResponse.json({ error: "Split must add up to 100%." }, { status: 400 });
      }
      data.needsPct = split.needs;
      data.wantsPct = split.wants;
      data.savingsPct = split.savings;
    }

    await db.budgetProfile.update({ where: { id: profile.id }, data });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error updating budget:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
