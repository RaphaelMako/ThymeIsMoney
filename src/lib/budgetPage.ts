import { db } from "./db";
import { budgetedTransactionsWhere } from "./budgetScope";

import { groupForPlaidCategory } from "./budget";
import { detailLabel, round2, type BudgetGroupKey, type CategoryNode } from "./categories";
import { PLAID_TAXONOMY } from "./plaidTaxonomy";
import { monthsInSpan } from "./categoryDetail";
import { carryInto, type RolloverSettings } from "./rollover";

export type ProfileSummary = {
  id: string;
  name: string;
  isActive: boolean;
  monthlyIncome: number;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
  windfallTarget: "SAVINGS" | "NEEDS" | "WANTS" | "CATEGORY";
  windfallCategoryId: string | null;
};

export type Windfall = {
  /** Income received this month beyond the declared take-home. */
  amount: number;
  target: "SAVINGS" | "NEEDS" | "WANTS" | "CATEGORY";
  targetCategoryId: string | null;
  targetLabel: string;
};

export type BudgetPageData = {
  profile: ProfileSummary | null;
  profiles: ProfileSummary[];
  nodes: CategoryNode[];
  /** Categories the user hasn't placed into a group yet. */
  unplaced: CategoryNode[];
  windfall: Windfall;
  months: string[];
  /** categoryId -> month -> spent */
  monthlySpend: Record<string, Record<string, number>>;
  merchants: { name: string; total: number; count: number }[];
  todayIso: string;
};

/**
 * Create a category for every Plaid detailed category the user has spent in,
 * mapped one-to-one so future transactions land automatically. The category
 * itself carries no placement — that lives per profile.
 */
export async function ensureCategoriesSeeded(userId: string): Promise<void> {
  // Seed the whole Plaid taxonomy, plus anything Plaid has actually sent that
  // isn't in it, so a new profile lists every category from the start.
  const observed = await db.transaction.groupBy({
    by: ["plaidCategoryPrimary", "plaidCategoryDetail"],
    where: { ...budgetedTransactionsWhere(userId), amount: { gt: 0 }, plaidCategoryDetail: { not: null } },
  });
  const known = new Set(PLAID_TAXONOMY.map((c) => c.detail));
  const rows = [
    ...PLAID_TAXONOMY.map((c) => ({
      plaidCategoryPrimary: c.primary,
      plaidCategoryDetail: c.detail,
    })),
    ...observed.filter((r) => r.plaidCategoryDetail && !known.has(r.plaidCategoryDetail)),
  ];

  const [mappings, categories] = await Promise.all([
    db.categoryMapping.findMany({ where: { userId }, select: { plaidDetail: true } }),
    db.category.findMany({ where: { userId }, select: { name: true } }),
  ]);
  const mapped = new Set(mappings.map((m) => m.plaidDetail));
  const taken = new Set(categories.map((c) => c.name));

  for (const row of rows) {
    const detail = row.plaidCategoryDetail;
    if (!detail || mapped.has(detail)) continue;
    // Income and incoming transfers aren't spending categories
    if (!groupForPlaidCategory(row.plaidCategoryPrimary)) continue;

    const base = detailLabel(detail, row.plaidCategoryPrimary);
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    taken.add(name);

    const category = await db.category.create({
      data: { userId, name, plaidPrimary: row.plaidCategoryPrimary },
    });
    await db.categoryMapping.create({
      data: { userId, categoryId: category.id, plaidDetail: detail },
    });
  }
}

/** Every profile holds a row for every category; new ones land in OTHER. */
export async function ensureProfileCoversCategories(
  userId: string,
  profileId: string
): Promise<void> {
  const [categories, existing] = await Promise.all([
    db.category.findMany({ where: { userId }, select: { id: true } }),
    db.budgetCategory.findMany({
      where: { budgetProfileId: profileId },
      select: { categoryId: true },
    }),
  ]);
  const have = new Set(existing.map((b) => b.categoryId));
  const missing = categories.filter((c) => !have.has(c.id));
  if (missing.length === 0) return;

  await db.budgetCategory.createMany({
    data: missing.map((c) => ({
      budgetProfileId: profileId,
      categoryId: c.id,
      group: "OTHER" as const,
      monthlyLimit: 0,
    })),
    skipDuplicates: true,
  });
}

export async function loadBudgetPage(userId: string, todayIso: string): Promise<BudgetPageData> {
  await ensureCategoriesSeeded(userId);

  const profileRows = await db.budgetProfile.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
  const active = profileRows.find((p) => p.isActive) ?? null;
  if (active) await ensureProfileCoversCategories(userId, active.id);

  const [placements, categories, mappings, transactions] = await Promise.all([
    active
      ? db.budgetCategory.findMany({ where: { budgetProfileId: active.id } })
      : Promise.resolve([]),
    db.category.findMany({ where: { userId }, orderBy: { name: "asc" } }),
    db.categoryMapping.findMany({ where: { userId } }),
    db.transaction.findMany({
      where: { ...budgetedTransactionsWhere(userId), amount: { gt: 0 }, plaidCategoryDetail: { not: null } },
        select: {
        id: true,
        name: true,
        merchantName: true,
        amount: true,
        date: true,
        plaidCategoryDetail: true,
      },
    }),
  ]);

  const detailToCategory = new Map(mappings.map((m) => [m.plaidDetail, m.categoryId]));
  const placementByCategory = new Map(placements.map((p) => [p.categoryId, p]));

  // Offsets reduce the effective cost of the expense they're attached to
  const offsets = await db.transactionOffset.findMany({ where: { userId } });
  const offsetByExpense = new Map<string, number>();
  for (const o of offsets) {
    offsetByExpense.set(
      o.expenseTransactionId,
      (offsetByExpense.get(o.expenseTransactionId) ?? 0) + Number(o.amount)
    );
  }

  const currentMonth = todayIso.slice(0, 7);
  const monthlySpend: Record<string, Record<string, number>> = {};
  const merchantTotals = new Map<string, { total: number; count: number }>();

  for (const t of transactions) {
    const categoryId = detailToCategory.get(t.plaidCategoryDetail as string);
    if (!categoryId) continue;
    const month = t.date.toISOString().slice(0, 7);
    // Never let repayments push an expense below zero
    const amount = Math.max(Number(t.amount) - (offsetByExpense.get(t.id) ?? 0), 0);

    monthlySpend[categoryId] ??= {};
    monthlySpend[categoryId][month] = round2((monthlySpend[categoryId][month] ?? 0) + amount);

    const key = t.merchantName ?? t.name;
    const entry = merchantTotals.get(key) ?? { total: 0, count: 0 };
    entry.total += amount;
    entry.count += 1;
    merchantTotals.set(key, entry);
  }

  // Build the tree from this profile's placements
  const allMonths = monthsInSpan(
    transactions.reduce((min, t) => {
      const iso = t.date.toISOString().slice(0, 10);
      return iso < min ? iso : min;
    }, `${currentMonth}-01`),
    todayIso
  );

  const byId = new Map<string, CategoryNode>();
  for (const c of categories) {
    const placement = placementByCategory.get(c.id);
    const base = placement ? Number(placement.monthlyLimit) : 0;
    const settings: RolloverSettings = {
      enabled: placement?.rolloverEnabled ?? false,
      cap: placement?.rolloverCap != null ? Number(placement.rolloverCap) : null,
      resetMonths: placement?.rolloverResetMonths ?? null,
      resetFrom: placement?.rolloverResetAt
        ? placement.rolloverResetAt.toISOString().slice(0, 7)
        : null,
    };
    const carry = carryInto(allMonths, currentMonth, base, monthlySpend[c.id] ?? {}, settings);

    byId.set(c.id, {
      id: c.id,
      name: c.name,
      group: (placement?.group ?? "OTHER") as BudgetGroupKey,
      budget: round2(base + carry),
      baseBudget: base,
      carry: round2(carry),
      rollover: settings,
      spent: monthlySpend[c.id]?.[currentMonth] ?? 0,
      children: [],
    });
  }
  const nodes: CategoryNode[] = [];
  const unplaced: CategoryNode[] = [];
  for (const c of categories) {
    const node = byId.get(c.id)!;
    const parentId = placementByCategory.get(c.id)?.parentCategoryId ?? null;
    const parent = parentId ? byId.get(parentId) : undefined;
    if (parent) parent.children.push(node);
    else if (node.group === "OTHER") unplaced.push(node);
    else nodes.push(node);
  }

  const earliest = transactions.reduce((min, t) => {
    const iso = t.date.toISOString().slice(0, 10);
    return iso < min ? iso : min;
  }, `${currentMonth}-01`);

  // Income Plaid saw this month, against the declared take-home
  const incomeRows = await db.transaction.findMany({
    where: {
      ...budgetedTransactionsWhere(userId),
      amount: { lt: 0 },
      plaidCategoryPrimary: "INCOME",
      date: {
        gte: new Date(`${currentMonth}-01T00:00:00Z`),
        lt: new Date(Date.UTC(Number(currentMonth.slice(0, 4)), Number(currentMonth.slice(5, 7)), 1)),
      },
    },
    select: { amount: true },
  });
  const incomeThisMonth = incomeRows.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
  const declared = Number(active?.monthlyIncome ?? 0);
  const windfallAmount = round2(Math.max(incomeThisMonth - declared, 0));
  const windfallTarget = (active?.windfallTarget ?? "SAVINGS") as Windfall["target"];
  const windfallCategoryId = active?.windfallCategoryId ?? null;
  const windfallLabel =
    windfallTarget === "CATEGORY"
      ? (categories.find((c) => c.id === windfallCategoryId)?.name ?? "a category")
      : windfallTarget.charAt(0) + windfallTarget.slice(1).toLowerCase();

  const toSummary = (p: (typeof profileRows)[number]): ProfileSummary => ({
    id: p.id,
    name: p.name,
    isActive: p.isActive,
    monthlyIncome: Number(p.monthlyIncome ?? 0),
    needsPct: Number(p.needsPct),
    wantsPct: Number(p.wantsPct),
    savingsPct: Number(p.savingsPct),
    windfallTarget: p.windfallTarget as Windfall["target"],
    windfallCategoryId: p.windfallCategoryId,
  });

  return {
    profile: active ? toSummary(active) : null,
    profiles: profileRows.map(toSummary),
    nodes,
    unplaced,
    windfall: {
      amount: windfallAmount,
      target: windfallTarget,
      targetCategoryId: windfallCategoryId,
      targetLabel: windfallLabel,
    },
    // Full history; the visualizer slices its own window from today backwards
    months: monthsInSpan(earliest, todayIso),
    monthlySpend,
    merchants: [...merchantTotals.entries()]
      .map(([name, v]) => ({ name, total: round2(v.total), count: v.count }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 12),
    todayIso,
  };
}
