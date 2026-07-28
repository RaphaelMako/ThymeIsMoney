import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureCategoriesSeeded } from "@/lib/budgetPage";
import { round2, type BudgetGroupKey } from "@/lib/categories";

const GROUPS: BudgetGroupKey[] = ["NEEDS", "WANTS", "SAVINGS"];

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

    const [categories, mappings, transactions] = await Promise.all([
      db.category.findMany({ where: { userId } }),
      db.categoryMapping.findMany({ where: { userId } }),
      db.transaction.findMany({
        where: { userId, amount: { gt: 0 }, plaidCategoryDetail: { not: null } },
        select: { amount: true, date: true, plaidCategoryDetail: true },
      }),
    ]);

    // Historical monthly average per category, used to weight the split
    const detailToCategory = new Map(mappings.map((m) => [m.plaidDetail, m.categoryId]));
    const totals = new Map<string, number>();
    const months = new Set<string>();
    for (const t of transactions) {
      const categoryId = detailToCategory.get(t.plaidCategoryDetail as string);
      if (!categoryId) continue;
      months.add(t.date.toISOString().slice(0, 7));
      totals.set(categoryId, (totals.get(categoryId) ?? 0) + Number(t.amount));
    }
    const monthCount = Math.max(months.size, 1);

    // Only leaves carry a limit — a parent's budget is the sum of its children
    const hasChildren = new Set(categories.filter((c) => c.parentId).map((c) => c.parentId!));
    const leaves = categories.filter((c) => !hasChildren.has(c.id));

    const limits = new Map<string, number>();
    for (const group of GROUPS) {
      const share =
        group === "NEEDS" ? split.needs : group === "WANTS" ? split.wants : split.savings;
      const allocation = income * share;
      const inGroup = leaves.filter((c) => c.group === group);
      if (inGroup.length === 0) continue;

      const weights = inGroup.map((c) => (totals.get(c.id) ?? 0) / monthCount);
      const weightSum = weights.reduce((a, b) => a + b, 0);
      inGroup.forEach((c, i) => {
        const portion = weightSum > 0 ? weights[i] / weightSum : 1 / inGroup.length;
        limits.set(c.id, round2(allocation * portion));
      });
    }

    const profile = await db.$transaction(async (tx) => {
      await tx.budgetProfile.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      });
      const created = await tx.budgetProfile.create({
        data: {
          userId,
          name: "50/30/20",
          type: "FIFTY_THIRTY_TWENTY",
          monthlyIncome: income,
          needsPct: split.needs,
          wantsPct: split.wants,
          savingsPct: split.savings,
          isActive: true,
        },
      });
      await tx.budgetCategory.createMany({
        data: [...limits.entries()].map(([categoryId, monthlyLimit]) => ({
          budgetProfileId: created.id,
          categoryId,
          monthlyLimit,
        })),
      });
      return created;
    });

    return NextResponse.json({ id: profile.id }, { status: 201 });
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
