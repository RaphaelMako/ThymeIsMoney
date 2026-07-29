"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GROUP_META, groupTotals, type CategoryNode } from "@/lib/categories";
import { flattenForAnalysis } from "@/lib/budgetInsights";
import type { ProfileSummary, Windfall } from "@/lib/budgetPage";
import BudgetHero, { HERO_COLORS, type HeroPair } from "./BudgetHero";
import BudgetTypeCard from "./BudgetTypeCard";
import SplitSlider, { type Split } from "./SplitSlider";
import CategoryBreakdown from "./CategoryBreakdown";
import BudgetVisualizer from "./BudgetVisualizer";
import BudgetExtras from "./BudgetExtras";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
type CoreKey = "NEEDS" | "WANTS" | "SAVINGS";
const CORE: CoreKey[] = ["NEEDS", "WANTS", "SAVINGS"];

export default function BudgetPageClient({
  name,
  nodes,
  unplaced,
  months,
  monthlySpend,
  merchants,
  todayIso,
  profile,
  profiles,
  windfall,
}: {
  name: string;
  nodes: CategoryNode[];
  unplaced: CategoryNode[];
  months: string[];
  monthlySpend: Record<string, Record<string, number>>;
  merchants: { name: string; total: number; count: number }[];
  todayIso: string;
  profile: ProfileSummary;
  profiles: ProfileSummary[];
  windfall: Windfall;
}) {
  const router = useRouter();
  const [split, setSplit] = useState<Split>({
    needs: profile.needsPct,
    wants: profile.wantsPct,
    savings: profile.savingsPct,
  });
  const showAmounts = false;
  const [busy, setBusy] = useState(false);
  const currentMonth = todayIso.slice(0, 7);
  const income = profile.monthlyIncome;

  const allocations: Record<CoreKey, number> = {
    NEEDS: income * split.needs,
    WANTS: income * split.wants,
    SAVINGS: income * split.savings,
  };
  // Unplanned income tops up the group it is routed to. A windfall aimed at a
  // single category lands in that category's group.
  if (windfall.amount > 0) {
    const targetGroup: CoreKey | null =
      windfall.target === "CATEGORY"
        ? ((nodes.find((n) => n.id === windfall.targetCategoryId)?.group ?? null) as CoreKey | null)
        : (windfall.target as CoreKey);
    if (targetGroup && targetGroup in allocations) allocations[targetGroup] += windfall.amount;
  }

  const totals = useMemo(
    () => ({
      NEEDS: groupTotals(nodes, "NEEDS"),
      WANTS: groupTotals(nodes, "WANTS"),
      SAVINGS: groupTotals(nodes, "SAVINGS"),
    }),
    [nodes]
  );

  const heroPairs: HeroPair[] = CORE.map((key) => ({
    label: GROUP_META.find((g) => g.key === key)!.label,
    spent: totals[key].spent,
    budget: allocations[key],
    spentColor: HERO_COLORS.groupSpent,
    budgetColor: HERO_COLORS.groupBudget,
    spentLabel: key === "SAVINGS" ? "Saved" : "Spent",
    favourableWhenOver: key === "SAVINGS",
  }));
  const totalSpent = CORE.reduce((s, k) => s + totals[k].spent, 0);
  heroPairs.push({
    label: "Total",
    spent: totalSpent,
    budget: income,
    spentColor: HERO_COLORS.totalSpent,
    budgetColor: HERO_COLORS.totalBudget,
  });

  const flat = useMemo(() => flattenForAnalysis(nodes, monthlySpend), [nodes, monthlySpend]);

  async function switchProfile(id: string) {
    setBusy(true);
    try {
      await fetch("/api/budget/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, activate: true }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col bg-zinc-50">
      <BudgetHero pairs={heroPairs} name={name} totalLeft={income - totalSpent} />

      <main className="mx-auto flex w-[92%] max-w-[80rem] flex-1 flex-col gap-14 py-12">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-zinc-500">
            Budget profile
            <select
              value={profile.id}
              onChange={(e) => switchProfile(e.target.value)}
              disabled={busy}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-bold text-black"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <Link
            href="/budget/setup"
            className="rounded-full bg-thyme-100 px-4 py-1.5 text-xs font-bold text-thyme-800 hover:bg-thyme-200"
          >
            Edit this budget
          </Link>
        </div>

        {unplaced.length > 0 && (
          <div className="rounded-2xl bg-amber-50 px-5 py-4">
            <p className="text-base font-bold text-amber-900">
              {unplaced.length} {unplaced.length === 1 ? "category is" : "categories are"} still in
              Other
            </p>
            <p className="mt-1 text-sm text-amber-800">
              {unplaced.map((c) => c.name).join(", ")} — these count toward your spending but
              aren&apos;t part of Needs, Wants or Savings yet.{" "}
              <Link href="/budget/setup" className="font-bold underline">
                Organise them
              </Link>
              .
            </p>
          </div>
        )}

        <BudgetTypeCard split={split} />

        <section>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <h2 className="text-4xl font-bold text-thyme-900">Your Split</h2>
            <Link
              href="/budget/setup?tab=settings"
              className="ml-auto rounded-full bg-thyme-100 px-4 py-1.5 text-xs font-bold text-thyme-800 hover:bg-thyme-200"
            >
              Edit split and income
            </Link>
          </div>
          <p className="mb-4 text-base font-bold text-zinc-800">
            Based on your monthly take-home income of {currency.format(income)}
          </p>
          {/* Read-only here — the setup page owns every edit */}
          <div className="pointer-events-none">
            <SplitSlider
              split={split}
              income={income}
              showAmounts={showAmounts}
              onChange={setSplit}
              onCommit={() => {}}
            />
          </div>
        </section>

        <CategoryBreakdown nodes={nodes} unplaced={unplaced} allocations={allocations} />

        <BudgetVisualizer categories={flat} months={months} currentMonth={currentMonth} />

        <BudgetExtras
          categories={flat}
          months={months}
          merchants={merchants}
          groupTotals={{
            NEEDS: { spent: totals.NEEDS.spent, allocation: allocations.NEEDS },
            WANTS: { spent: totals.WANTS.spent, allocation: allocations.WANTS },
            SAVINGS: { spent: totals.SAVINGS.spent, allocation: allocations.SAVINGS },
          }}
          todayIso={todayIso}
        />
      </main>
    </div>
  );
}
