import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";

const GROUPS = new Set(["NEEDS", "WANTS", "SAVINGS", "OTHER"]);

async function activeProfile(userId: string) {
  return db.budgetProfile.findFirst({ where: { userId, isActive: true } });
}

/** Create a category and place it in the active profile. */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { name, group, parentCategoryId } = (await req.json()) as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "A name is required." }, { status: 400 });
    }
    const placement = typeof group === "string" && GROUPS.has(group) ? group : "OTHER";

    const existing = await db.category.findFirst({ where: { userId, name: name.trim() } });
    if (existing) {
      return NextResponse.json(
        { error: "You already have a category with that name." },
        { status: 409 }
      );
    }

    const profile = await activeProfile(userId);
    const category = await db.category.create({ data: { userId, name: name.trim() } });

    if (profile) {
      await db.budgetCategory.create({
        data: {
          budgetProfileId: profile.id,
          categoryId: category.id,
          group: placement as "NEEDS" | "WANTS" | "SAVINGS" | "OTHER",
          parentCategoryId:
            typeof parentCategoryId === "string" && parentCategoryId ? parentCategoryId : null,
          monthlyLimit: 0,
        },
      });
    }

    return NextResponse.json({ id: category.id }, { status: 201 });
  } catch (error) {
    console.error("Error creating category:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}

type Update = {
  id: string;
  name?: string;
  group?: string;
  parentCategoryId?: string | null;
  monthlyLimit?: number;
  sortOrder?: number;
  rolloverEnabled?: boolean;
  rolloverCap?: number | null;
  rolloverResetMonths?: number | null;
  /** true zeroes the carried balance from this month onward */
  resetRolloverNow?: boolean;
};

/**
 * Bulk-update placements in the active profile. Renames touch the category
 * itself; group, nesting and limits belong to the profile.
 */
export async function PATCH(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { updates } = (await req.json()) as { updates?: Update[] };
    if (!Array.isArray(updates) || updates.length === 0) {
      return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
    }

    const ids = [...new Set(updates.map((u) => u.id))];
    const owned = await db.category.findMany({ where: { userId, id: { in: ids } } });
    if (owned.length !== ids.length) {
      return NextResponse.json({ error: "Unknown category." }, { status: 404 });
    }

    const profile = await activeProfile(userId);
    if (!profile) return NextResponse.json({ error: "No active budget." }, { status: 404 });

    await db.$transaction(async (tx) => {
      for (const u of updates) {
        if (typeof u.name === "string" && u.name.trim()) {
          await tx.category.update({ where: { id: u.id }, data: { name: u.name.trim() } });
        }

        const placement: Record<string, unknown> = {};
        if (typeof u.group === "string" && GROUPS.has(u.group)) placement.group = u.group;
        if (u.parentCategoryId !== undefined) {
          // A category can't be its own parent
          placement.parentCategoryId = u.parentCategoryId === u.id ? null : u.parentCategoryId || null;
        }
        if (u.monthlyLimit !== undefined) {
          const limit = Number(u.monthlyLimit);
          if (Number.isFinite(limit) && limit >= 0) placement.monthlyLimit = limit;
        }
        if (typeof u.sortOrder === "number") placement.sortOrder = u.sortOrder;
        if (typeof u.rolloverEnabled === "boolean") placement.rolloverEnabled = u.rolloverEnabled;
        if (u.rolloverCap !== undefined) {
          const cap = u.rolloverCap === null ? null : Number(u.rolloverCap);
          placement.rolloverCap = cap != null && Number.isFinite(cap) && cap >= 0 ? cap : null;
        }
        if (u.rolloverResetMonths !== undefined) {
          const n = u.rolloverResetMonths === null ? null : Number(u.rolloverResetMonths);
          placement.rolloverResetMonths = n != null && Number.isInteger(n) && n > 0 ? n : null;
        }
        if (u.resetRolloverNow) placement.rolloverResetAt = new Date();

        if (Object.keys(placement).length > 0) {
          await tx.budgetCategory.upsert({
            where: {
              budgetProfileId_categoryId: { budgetProfileId: profile.id, categoryId: u.id },
            },
            update: placement,
            create: {
              budgetProfileId: profile.id,
              categoryId: u.id,
              group: (placement.group as "OTHER") ?? "OTHER",
              parentCategoryId: (placement.parentCategoryId as string | null) ?? null,
              monthlyLimit: (placement.monthlyLimit as number) ?? 0,
            },
          });
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error updating categories:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}

/** Delete a category outright, across every profile. */
export async function DELETE(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "An id is required." }, { status: 400 });

    const category = await db.category.findFirst({ where: { id, userId } });
    if (!category) return NextResponse.json({ error: "Not found." }, { status: 404 });

    await db.category.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting category:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
