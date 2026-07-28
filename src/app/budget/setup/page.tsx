import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { groupForPlaidCategory } from "@/lib/budget";
import { ensureCategoriesSeeded, ensureProfileCoversCategories } from "@/lib/budgetPage";
import { loadCategoryPayload } from "@/lib/categoryPayload";
import AppShell from "@/components/AppShell";
import CategorySetup, { type SetupCategory } from "@/components/budget/CategorySetup";
import type { BudgetGroupKey } from "@/lib/categories";

export const metadata = { title: "Organise categories — Thyme" };

export default async function BudgetSetupPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const userId = session.user.id;

  await ensureCategoriesSeeded(userId);

  let profiles = await db.budgetProfile.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  if (profiles.length === 0) {
    const created = await db.budgetProfile.create({
      data: { userId, name: "My budget", type: "FIFTY_THIRTY_TWENTY", isActive: true },
    });
    profiles = [created];
  }
  const active = profiles.find((p) => p.isActive) ?? profiles[0];
  await ensureProfileCoversCategories(userId, active.id);

  const [categories, placements, payload] = await Promise.all([
    db.category.findMany({ where: { userId }, orderBy: { name: "asc" } }),
    db.budgetCategory.findMany({ where: { budgetProfileId: active.id } }),
    loadCategoryPayload(userId),
  ]);
  const byCategory = new Map(placements.map((p) => [p.categoryId, p]));

  const setupCategories: SetupCategory[] = categories.map((c) => {
    const placement = byCategory.get(c.id);
    return {
      id: c.id,
      name: c.name,
      group: (placement?.group ?? "OTHER") as BudgetGroupKey,
      parentCategoryId: placement?.parentCategoryId ?? null,
      suggestedGroup: groupForPlaidCategory(c.plaidPrimary),
    };
  });

  return (
    <AppShell monthlyIncome={payload.monthlyIncome}>
      <CategorySetup
        categories={setupCategories}
        profiles={profiles.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
        activeProfileName={active.name}
      />
    </AppShell>
  );
}
