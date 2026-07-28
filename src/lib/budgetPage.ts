import { db } from "./db";
import { groupForPlaidCategory } from "./budget";
import { detailLabel, round2, type BudgetGroupKey, type CategoryNode } from "./categories";
import { monthsInSpan } from "./categoryDetail";

export type BudgetPageData = {
  profile: {
    id: string;
    monthlyIncome: number;
    needsPct: number;
    wantsPct: number;
    savingsPct: number;
  } | null;
  nodes: CategoryNode[];
  months: string[];
  /** categoryId -> month -> spent */
  monthlySpend: Record<string, Record<string, number>>;
  merchants: { name: string; total: number; count: number }[];
  todayIso: string;
};

/**
 * Create a category for every Plaid detailed category the user has spent in,
 * mapped one-to-one so future transactions land automatically. Runs on each
 * page load; already-mapped details are skipped.
 */
export async function ensureCategoriesSeeded(userId: string): Promise<void> {
  const rows = await db.transaction.groupBy({
    by: ["plaidCategoryPrimary", "plaidCategoryDetail"],
    where: { userId, amount: { gt: 0 }, plaidCategoryDetail: { not: null } },
    _sum: { amount: true },
  });

  const [mappings, categories, profile, monthRows] = await Promise.all([
    db.categoryMapping.findMany({ where: { userId }, select: { plaidDetail: true } }),
    db.category.findMany({ where: { userId }, select: { name: true } }),
    db.budgetProfile.findFirst({
      where: { userId, isActive: true },
      include: { budgetCategories: { select: { categoryId: true } } },
    }),
    db.transaction.findMany({
      where: { userId, amount: { gt: 0 } },
      select: { date: true },
    }),
  ]);
  const mapped = new Set(mappings.map((m) => m.plaidDetail));
  const taken = new Set(categories.map((c) => c.name));
  const monthCount = Math.max(
    new Set(monthRows.map((t) => t.date.toISOString().slice(0, 7))).size,
    1
  );

  for (const row of rows) {
    const detail = row.plaidCategoryDetail;
    if (!detail || mapped.has(detail)) continue;
    const group = groupForPlaidCategory(row.plaidCategoryPrimary);
    if (!group) continue;

    const base = detailLabel(detail, row.plaidCategoryPrimary);
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    taken.add(name);

    const category = await db.category.create({
      data: { userId, name, plaidPrimary: row.plaidCategoryPrimary, group },
    });
    await db.categoryMapping.create({
      data: { userId, categoryId: category.id, plaidDetail: detail },
    });

    // Start a brand-new category at its own historical average, so the page is
    // useful immediately. Existing limits are never touched; if this pushes a
    // group past its allocation the breakdown says so rather than hiding it.
    if (profile) {
      await db.budgetCategory.create({
        data: {
          budgetProfileId: profile.id,
          categoryId: category.id,
          monthlyLimit: round2(Number(row._sum.amount ?? 0) / monthCount),
        },
      });
    }
  }
}

export async function loadBudgetPage(userId: string, todayIso: string): Promise<BudgetPageData> {
  await ensureCategoriesSeeded(userId);

  const [profileRow, categories, mappings, transactions] = await Promise.all([
    db.budgetProfile.findFirst({
      where: { userId, isActive: true },
      include: { budgetCategories: true },
    }),
    db.category.findMany({ where: { userId }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.categoryMapping.findMany({ where: { userId } }),
    db.transaction.findMany({
      where: { userId, amount: { gt: 0 }, plaidCategoryDetail: { not: null } },
      select: { name: true, merchantName: true, amount: true, date: true, plaidCategoryDetail: true },
    }),
  ]);

  const detailToCategory = new Map(mappings.map((m) => [m.plaidDetail, m.categoryId]));
  const limits = new Map(
    (profileRow?.budgetCategories ?? []).map((bc) => [bc.categoryId, Number(bc.monthlyLimit)])
  );

  const currentMonth = todayIso.slice(0, 7);
  const monthlySpend: Record<string, Record<string, number>> = {};
  const merchantTotals = new Map<string, { total: number; count: number }>();

  for (const t of transactions) {
    const categoryId = detailToCategory.get(t.plaidCategoryDetail as string);
    if (!categoryId) continue;
    const month = t.date.toISOString().slice(0, 7);
    const amount = Number(t.amount);

    monthlySpend[categoryId] ??= {};
    monthlySpend[categoryId][month] = round2((monthlySpend[categoryId][month] ?? 0) + amount);

    const key = t.merchantName ?? t.name;
    const entry = merchantTotals.get(key) ?? { total: 0, count: 0 };
    entry.total += amount;
    entry.count += 1;
    merchantTotals.set(key, entry);
  }

  // Build the tree, with each node's own spend for the current month
  const byId = new Map<string, CategoryNode>();
  for (const c of categories) {
    byId.set(c.id, {
      id: c.id,
      name: c.name,
      group: c.group as BudgetGroupKey,
      budget: limits.get(c.id) ?? 0,
      spent: monthlySpend[c.id]?.[currentMonth] ?? 0,
      children: [],
    });
  }
  const nodes: CategoryNode[] = [];
  for (const c of categories) {
    const node = byId.get(c.id)!;
    const parent = c.parentId ? byId.get(c.parentId) : undefined;
    if (parent) parent.children.push(node);
    else nodes.push(node);
  }

  const earliest = transactions.reduce(
    (min, t) => {
      const iso = t.date.toISOString().slice(0, 10);
      return iso < min ? iso : min;
    },
    `${currentMonth}-01`
  );
  const months = monthsInSpan(earliest, todayIso).slice(-12);

  return {
    profile: profileRow
      ? {
          id: profileRow.id,
          monthlyIncome: Number(profileRow.monthlyIncome ?? 0),
          needsPct: Number(profileRow.needsPct),
          wantsPct: Number(profileRow.wantsPct),
          savingsPct: Number(profileRow.savingsPct),
        }
      : null,
    nodes,
    months,
    monthlySpend,
    merchants: [...merchantTotals.entries()]
      .map(([name, v]) => ({ name, total: round2(v.total), count: v.count }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 12),
    todayIso,
  };
}
