"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  GROUP_META,
  groupTotals,
  type BudgetGroupKey,
  type CategoryNode,
} from "@/lib/categories";
import { flattenForAnalysis } from "@/lib/budgetInsights";
import type { ProfileSummary, Windfall } from "@/lib/budgetPage";
import BudgetHero, { HERO_COLORS, type HeroPair } from "./BudgetHero";
import BudgetTypeCard from "./BudgetTypeCard";
import SplitSlider, { type Split } from "./SplitSlider";
import CategoryBreakdown from "./CategoryBreakdown";
import BudgetVisualizer from "./BudgetVisualizer";
import BudgetExtras from "./BudgetExtras";
import ProfileSettings from "./ProfileSettings";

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
  const [showAmounts, setShowAmounts] = useState(false);
  const [editingIncome, setEditingIncome] = useState(false);
  const [incomeDraft, setIncomeDraft] = useState(String(Math.round(profile.monthlyIncome)));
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

  async function patchBudget(body: Record<string, number>) {
    setBusy(true);
    try {
      await fetch("/api/budget", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const commitSplit = (next: Split) =>
    patchBudget({ needsPct: next.needs, wantsPct: next.wants, savingsPct: next.savings });

  async function saveIncome() {
    const value = Number(incomeDraft);
    if (!Number.isFinite(value) || value <= 0) return;
    setEditingIncome(false);
    await patchBudget({ monthlyIncome: value });
  }

  async function renameProfile() {
    const next = window.prompt("Rename this budget profile", profile.name);
    if (!next || !next.trim() || next.trim() === profile.name) return;
    setBusy(true);
    try {
      await fetch("/api/budget/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: profile.id, name: next.trim() }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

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
          <button
            onClick={renameProfile}
            disabled={busy}
            className="rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-200 disabled:opacity-50"
          >
            Rename
          </button>
          <Link
            href="/budget/setup"
            className="rounded-full bg-thyme-100 px-4 py-1.5 text-xs font-bold text-thyme-800 hover:bg-thyme-200"
          >
            Organise categories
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

        <ProfileSettings profile={profile} windfall={windfall} nodes={nodes} />

        <BudgetTypeCard split={split} />

        <section>
          <h2 className="mb-2 text-4xl font-bold text-thyme-900">Define Your Split</h2>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <p className="flex items-center gap-2 text-base font-bold text-zinc-800">
              Based on your monthly take-home income of
              {editingIncome ? (
                <span className="flex items-center gap-2">
                  <span className="relative">
                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm text-zinc-400">
                      $
                    </span>
                    <input
                      autoFocus
                      type="number"
                      min={1}
                      step="0.01"
                      value={incomeDraft}
                      onChange={(e) => setIncomeDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveIncome();
                        if (e.key === "Escape") setEditingIncome(false);
                      }}
                      className="w-32 rounded-lg border border-zinc-300 py-1 pl-5 pr-2 text-base text-black"
                    />
                  </span>
                  <button
                    onClick={saveIncome}
                    className="rounded-full bg-thyme-800 px-3 py-1 text-xs font-bold text-white"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setEditingIncome(false)}
                    className="text-xs font-bold text-zinc-500"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  onClick={() => {
                    setIncomeDraft(String(Math.round(income)));
                    setEditingIncome(true);
                  }}
                  className="rounded-lg px-2 py-0.5 text-thyme-800 underline decoration-dotted underline-offset-4 hover:bg-thyme-50"
                  title="Edit your take-home income"
                >
                  {currency.format(income)}
                </button>
              )}
            </p>
            <div className="ml-auto flex items-center rounded-full bg-zinc-100 p-0.5">
              {[
                { amounts: false, label: "$" },
                { amounts: true, label: "%" },
              ].map((t) => (
                <button
                  key={t.label}
                  onClick={() => setShowAmounts(!t.amounts)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    showAmounts === !t.amounts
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
            Drag either divider to change the split. Your category budgets stay where they are, so
            a group can end up over or under its new allocation.
          </p>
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
