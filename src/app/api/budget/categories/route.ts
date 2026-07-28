import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";

const GROUPS = new Set(["NEEDS", "WANTS", "SAVINGS"]);

/** Create a category, optionally nested under a parent. */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { name, group, parentId } = (await req.json()) as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "A name is required." }, { status: 400 });
    }
    if (typeof group !== "string" || !GROUPS.has(group)) {
      return NextResponse.json({ error: "Invalid group." }, { status: 400 });
    }

    let parent = null;
    if (typeof parentId === "string" && parentId) {
      parent = await db.category.findFirst({ where: { id: parentId, userId } });
      if (!parent) return NextResponse.json({ error: "Parent not found." }, { status: 404 });
    }

    const existing = await db.category.findFirst({ where: { userId, name: name.trim() } });
    if (existing) {
      return NextResponse.json({ error: "You already have a category with that name." }, { status: 409 });
    }

    const category = await db.category.create({
      data: {
        userId,
        name: name.trim(),
        // A child always belongs to its parent's group
        group: (parent?.group ?? group) as "NEEDS" | "WANTS" | "SAVINGS",
        parentId: parent?.id ?? null,
      },
    });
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
  parentId?: string | null;
  monthlyLimit?: number;
};

/** Bulk-update categories: rename, regroup, re-parent, and set limits. */
export async function PATCH(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { updates } = (await req.json()) as { updates?: Update[] };
    if (!Array.isArray(updates) || updates.length === 0) {
      return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
    }

    const ids = updates.map((u) => u.id);
    const owned = await db.category.findMany({ where: { userId, id: { in: ids } } });
    if (owned.length !== new Set(ids).size) {
      return NextResponse.json({ error: "Unknown category." }, { status: 404 });
    }

    const profile = await db.budgetProfile.findFirst({ where: { userId, isActive: true } });

    await db.$transaction(async (tx) => {
      for (const u of updates) {
        const data: Record<string, unknown> = {};
        if (typeof u.name === "string" && u.name.trim()) data.name = u.name.trim();
        if (typeof u.group === "string" && GROUPS.has(u.group)) data.group = u.group;
        if (u.parentId !== undefined) {
          // Guard against a category becoming its own ancestor
          if (u.parentId === u.id) continue;
          data.parentId = u.parentId || null;
        }
        if (Object.keys(data).length > 0) {
          await tx.category.update({ where: { id: u.id }, data });
        }

        if (u.monthlyLimit !== undefined && profile) {
          const limit = Number(u.monthlyLimit);
          if (!Number.isFinite(limit) || limit < 0) continue;
          await tx.budgetCategory.upsert({
            where: {
              budgetProfileId_categoryId: { budgetProfileId: profile.id, categoryId: u.id },
            },
            update: { monthlyLimit: limit },
            create: { budgetProfileId: profile.id, categoryId: u.id, monthlyLimit: limit },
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

/** Delete a category. Its Plaid mappings and children go with it. */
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
