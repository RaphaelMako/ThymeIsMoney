import { NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureCategoriesSeeded, ensureProfileCoversCategories } from "@/lib/budgetPage";

/** Create a profile, blank or duplicated from an existing one. */
export async function POST(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { name, duplicateFrom, activate } = (await req.json()) as Record<string, unknown>;
    if (typeof name !== "string" || !name.trim()) {
      return NextResponse.json({ error: "A name is required." }, { status: 400 });
    }

    await ensureCategoriesSeeded(userId);

    let source = null;
    if (typeof duplicateFrom === "string" && duplicateFrom) {
      source = await db.budgetProfile.findFirst({
        where: { id: duplicateFrom, userId },
        include: { budgetCategories: true },
      });
      if (!source) return NextResponse.json({ error: "Source profile not found." }, { status: 404 });
    }

    const makeActive = activate !== false;
    const profile = await db.$transaction(async (tx) => {
      if (makeActive) {
        await tx.budgetProfile.updateMany({
          where: { userId, isActive: true },
          data: { isActive: false },
        });
      }
      const created = await tx.budgetProfile.create({
        data: {
          userId,
          name: name.trim(),
          type: "FIFTY_THIRTY_TWENTY",
          isActive: makeActive,
          monthlyIncome: source?.monthlyIncome ?? null,
          needsPct: source?.needsPct ?? 0.5,
          wantsPct: source?.wantsPct ?? 0.3,
          savingsPct: source?.savingsPct ?? 0.2,
        },
      });
      if (source) {
        await tx.budgetCategory.createMany({
          data: source.budgetCategories.map((bc) => ({
            budgetProfileId: created.id,
            categoryId: bc.categoryId,
            group: bc.group,
            parentCategoryId: bc.parentCategoryId,
            sortOrder: bc.sortOrder,
            monthlyLimit: bc.monthlyLimit,
          })),
        });
      }
      return created;
    });

    // A blank profile still lists every category, all sitting in OTHER
    await ensureProfileCoversCategories(userId, profile.id);

    return NextResponse.json({ id: profile.id }, { status: 201 });
  } catch (error) {
    console.error("Error creating profile:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}

/** Rename a profile, or make it the active one. */
export async function PATCH(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const { id, name, activate } = (await req.json()) as Record<string, unknown>;
    if (typeof id !== "string") {
      return NextResponse.json({ error: "An id is required." }, { status: 400 });
    }
    const profile = await db.budgetProfile.findFirst({ where: { id, userId } });
    if (!profile) return NextResponse.json({ error: "Not found." }, { status: 404 });

    await db.$transaction(async (tx) => {
      if (activate === true) {
        await tx.budgetProfile.updateMany({
          where: { userId, isActive: true },
          data: { isActive: false },
        });
      }
      await tx.budgetProfile.update({
        where: { id },
        data: {
          ...(typeof name === "string" && name.trim() ? { name: name.trim() } : {}),
          ...(activate === true ? { isActive: true } : {}),
        },
      });
    });

    if (activate === true) await ensureProfileCoversCategories(userId, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error updating profile:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  try {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "An id is required." }, { status: 400 });

    const profiles = await db.budgetProfile.findMany({ where: { userId } });
    const target = profiles.find((p) => p.id === id);
    if (!target) return NextResponse.json({ error: "Not found." }, { status: 404 });
    if (profiles.length === 1) {
      return NextResponse.json({ error: "You need at least one profile." }, { status: 409 });
    }

    await db.$transaction(async (tx) => {
      await tx.budgetProfile.delete({ where: { id } });
      if (target.isActive) {
        const next = profiles.find((p) => p.id !== id)!;
        await tx.budgetProfile.update({ where: { id: next.id }, data: { isActive: true } });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting profile:", error);
    return NextResponse.json({ error: "A server error occurred." }, { status: 500 });
  }
}
