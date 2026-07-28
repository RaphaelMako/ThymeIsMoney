"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  GROUP_META,
  groupTotals,
  type BudgetGroupKey,
  type CategoryNode,
} from "@/lib/categories";
import { flattenForAnalysis } from "@/lib/budgetInsights";
import BudgetHero from "./BudgetHero";
import BudgetTypeCard from "./BudgetTypeCard";
import SplitSlider, { type Split } from "./SplitSlider";
import CategoryBreakdown from "./CategoryBreakdown";
import BudgetVisualizer from "./BudgetVisualizer";
import BudgetExtras from "./BudgetExtras";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default function BudgetPageClient({
  name,
  nodes,
  months,
  monthlySpend,
  merchants,
  todayIso,
  income,
  initialSplit,
}: {
  name: string;
  nodes: CategoryNode[];
  months: string[];
  monthlySpend: Record<string, Record<string, number>>;
  merchants: { name: string; total: number; count: number }[];
  todayIso: string;
  income: number;
  initialSplit: Split;
}) {
  const router = useRouter();
  const [split, setSplit] = useState<Split>(initialSplit);
  const [showAmounts, setShowAmounts] = useState(false);
  const [saving, setSaving] = useState(false);
  const currentMonth = todayIso.slice(0, 7);

  const allocations: Record<BudgetGroupKey, number> = {
    NEEDS: income * split.needs,
    WANTS: income * split.wants,
    SAVINGS: income * split.savings,
  };

  const totals = useMemo(
    () => ({
      NEEDS: groupTotals(nodes, "NEEDS"),
      WANTS: groupTotals(nodes, "WANTS"),
      SAVINGS: groupTotals(nodes, "SAVINGS"),
    }),
    [nodes]
  );

  const heroPairs = [
    ...GROUP_META.map((g) => ({
      label: g.label,
      spent: totals[g.key].spent,
      budget: allocations[g.key],
      color: g.color,
    })),
  ];
  heroPairs.push({
    label: "Total",
    spent: GROUP_META.reduce((s, g) => s + totals[g.key].spent, 0),
    budget: income,
    color: "#1b4c2e",
  });

  const flat = useMemo(() => flattenForAnalysis(nodes, monthlySpend), [nodes, monthlySpend]);

  async function commitSplit(next: Split) {
    setSaving(true);
    try {
      await fetch("/api/budget", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          needsPct: next.needs,
          wantsPct: next.wants,
          savingsPct: next.savings,
        }),
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col bg-zinc-50">
      <BudgetHero pairs={heroPairs} name={name} />

      <main className="mx-auto flex w-[92%] max-w-[80rem] flex-1 flex-col gap-14 py-12">
        <BudgetTypeCard split={split} />

        <section>
          <h2 className="mb-2 text-4xl font-bold text-thyme-900">Define Your Split</h2>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <p className="text-base font-bold text-zinc-800">
              Based on your monthly take-home income of {currency.format(income)}
            </p>
            <div className="ml-auto flex items-center rounded-full bg-zinc-100 p-0.5">
              {[
                { key: false, label: "$" },
                { key: true, label: "%" },
              ].map((t) => (
                <button
                  key={t.label}
                  onClick={() => setShowAmounts(!t.key)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    showAmounts === !t.key
                      ? "bg-thyme-800 text-white"
                      : "text-zinc-500 hover:text-zinc-800"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <SplitSlider
            split={split}
            income={income}
            showAmounts={showAmounts}
            onChange={setSplit}
            onCommit={commitSplit}
          />
          <p className="mt-2 text-sm text-zinc-400">
            Drag either divider to change the split{saving ? " — saving…" : ""}. Your category
            budgets stay where they are, so a group can end up over or under its new allocation.
          </p>
        </section>

        <CategoryBreakdown nodes={nodes} allocations={allocations} />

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
