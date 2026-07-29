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

export default async function BudgetSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; category?: string }>;
}) {
  const { tab, category: focusCategoryId } = await searchParams;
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
      monthlyLimit: placement ? Number(placement.monthlyLimit) : 0,
      rolloverEnabled: placement?.rolloverEnabled ?? false,
      rolloverCap: placement?.rolloverCap != null ? Number(placement.rolloverCap) : null,
      rolloverResetMonths: placement?.rolloverResetMonths ?? null,
    };
  });

  return (
    <AppShell monthlyIncome={payload.monthlyIncome}>
      <CategorySetup
        categories={setupCategories}
        profiles={profiles.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
        activeProfileName={active.name}
        income={Number(active.monthlyIncome ?? 0)}
        initialSplit={{
          needs: Number(active.needsPct),
          wants: Number(active.wantsPct),
          savings: Number(active.savingsPct),
        }}
        windfallTarget={active.windfallTarget}
        windfallCategoryId={active.windfallCategoryId}
        initialTab={tab === "amounts" || tab === "settings" ? tab : "categories"}
        focusCategoryId={focusCategoryId}
      />
    </AppShell>
  );
}
