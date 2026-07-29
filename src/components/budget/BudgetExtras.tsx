"use client";

import { Fragment, useMemo, useState } from "react";
import { monthLabelShort } from "@/lib/categoryDetail";
import { GROUP_META } from "@/lib/categories";
import type { FlatCategory } from "@/lib/budgetInsights";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const currency0 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const VIEWS = [
  { key: "heatmap", label: "Heatmap" },
  { key: "ranking", label: "Over / under" },
  { key: "merchants", label: "Top merchants" },
  { key: "pace", label: "Group pace" },
] as const;
type ViewKey = (typeof VIEWS)[number]["key"];

/** Green under budget, amber near it, red over. */
function heatColor(ratio: number | null): string {
  if (ratio === null) return "#f4f4f5";
  if (ratio > 1.15) return "#a8565c";
  if (ratio > 1.0) return "#cf9a70";
  if (ratio > 0.9) return "#d3c37f";
  if (ratio > 0.5) return "#84a473";
  return "#bcd6b0";
}

export default function BudgetExtras({
  categories,
  months,
  merchants,
  groupTotals,
  todayIso,
}: {
  categories: FlatCategory[];
  months: string[];
  merchants: { name: string; total: number; count: number }[];
  groupTotals: Record<"NEEDS" | "WANTS" | "SAVINGS", { spent: number; allocation: number }>;
  todayIso: string;
}) {
  const [view, setView] = useState<ViewKey>("heatmap");
  const budgeted = useMemo(() => categories.filter((c) => c.budget > 0), [categories]);

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h2 className="text-4xl font-bold text-thyme-900">More Views</h2>
        <div className="ml-auto flex flex-wrap gap-2">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                view === v.key ? "bg-thyme-800 text-white" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {view === "heatmap" && <Heatmap categories={budgeted} months={months} />}
      {view === "ranking" && <Ranking categories={budgeted} months={months} />}
      {view === "merchants" && <Merchants merchants={merchants} />}
      {view === "pace" && <GroupPace groupTotals={groupTotals} todayIso={todayIso} />}
    </section>
  );
}

function Heatmap({ categories, months }: { categories: FlatCategory[]; months: string[] }) {
  if (categories.length === 0) {
    return <p className="text-sm text-zinc-400">Set some category budgets to fill this in.</p>;
  }

  return (
    <div>
      {/*
        GitHub-contributions style: one square per category-month, sized by the
        grid rather than fixed pixels so the whole widget fits its container
        without scrolling however many months are in range.
      */}
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `minmax(7rem, max-content) repeat(${months.length}, minmax(0, 1fr))` }}
      >
        <span />
        {months.map((m) => (
          <span key={m} className="truncate text-center text-[10px] text-zinc-500">
            {monthLabelShort(m).replace(" ", "\u2009")}
          </span>
        ))}

        {categories.map((c) => (
          <Fragment key={c.id}>
            <span className="truncate pr-2 text-right text-xs font-bold leading-none text-zinc-700">
              {c.name}
            </span>
            {months.map((m) => {
              const spent = c.monthly[m] ?? 0;
              const ratio = spent === 0 ? null : spent / c.budget;
              return (
                <span
                  key={m}
                  title={`${c.name}, ${monthLabelShort(m)} — ${currency.format(spent)} of ${currency.format(c.budget)}${ratio ? ` (${Math.round(ratio * 100)}%)` : ""}`}
                  className="aspect-square w-full rounded-[3px] border border-black/25"
                  style={{ backgroundColor: heatColor(ratio) }}
                />
              );
            })}
          </Fragment>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-zinc-600">
        <span>Less</span>
        {[null, 0.3, 0.7, 0.95, 1.05, 1.3].map((r, i) => (
          <span
            key={i}
            title={
              r === null
                ? "No spend"
                : r < 0.9
                  ? "Under budget"
                  : r <= 1
                    ? "Near budget"
                    : "Over budget"
            }
            className="h-3.5 w-3.5 rounded-[3px] border border-black/25"
            style={{ backgroundColor: heatColor(r) }}
          />
        ))}
        <span>More</span>
        <span className="ml-2 text-zinc-400">
          Green is under budget, amber near it, red over.
        </span>
      </div>
    </div>
  );
}

function Ranking({ categories, months }: { categories: FlatCategory[]; months: string[] }) {
  const rows = useMemo(
    () =>
      categories
        .map((c) => {
          const active = months.map((m) => c.monthly[m] ?? 0).filter((v) => v > 0);
          const average = active.length
            ? active.reduce((a, b) => a + b, 0) / active.length / c.budget
            : 0;
          return { ...c, average, monthsWithSpend: active.length };
        })
        .filter((c) => c.monthsWithSpend > 0)
        .sort((a, b) => b.average - a.average),
    [categories, months]
  );

  if (rows.length === 0) {
    return <p className="text-sm text-zinc-400">No spending against a budget yet.</p>;
  }
  const scale = Math.max(1.5, ...rows.map((r) => r.average));

  return (
    <div className="flex flex-col gap-3">
      {rows.map((r) => {
        const over = r.average > 1;
        return (
          <div key={r.id}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate font-bold text-zinc-800">{r.name}</span>
              <span className={over ? "text-bad-600" : "text-good-700"}>
                {Math.round(r.average * 100)}% of budget on an average month
              </span>
            </div>
            <div className="relative h-3.5 w-full rounded-full bg-zinc-100">
              <div
                className="h-3.5 rounded-full"
                style={{
                  width: `${Math.min((r.average / scale) * 100, 100)}%`,
                  backgroundColor: over ? "#a8565c" : "#5c7f46",
                }}
              />
              <span
                className="absolute inset-y-0 w-0.5 bg-thyme-950"
                style={{ left: `${(1 / scale) * 100}%` }}
                title="Budget"
              />
            </div>
          </div>
        );
      })}
      <p className="mt-1 text-xs text-zinc-400">
        The dark line marks 100% of budget. Bars past it are categories you typically overspend.
      </p>
    </div>
  );
}

function Merchants({ merchants }: { merchants: { name: string; total: number; count: number }[] }) {
  if (merchants.length === 0) return <p className="text-sm text-zinc-400">No transactions yet.</p>;
  const max = merchants[0].total;

  return (
    <div className="flex flex-col gap-3">
      {merchants.map((m) => (
        <div key={m.name}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-bold text-zinc-800">{m.name}</span>
            <span className="shrink-0 text-zinc-500">
              {currency.format(m.total)}
              <span className="ml-2 text-xs text-zinc-400">
                {m.count} {m.count === 1 ? "visit" : "visits"}
              </span>
            </span>
          </div>
          <div className="h-3.5 w-full rounded-full bg-zinc-100">
            <div
              className="h-3.5 rounded-full"
              style={{ width: `${(m.total / max) * 100}%`, backgroundColor: "#85C3CE" }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function GroupPace({
  groupTotals,
  todayIso,
}: {
  groupTotals: Record<"NEEDS" | "WANTS" | "SAVINGS", { spent: number; allocation: number }>;
  todayIso: string;
}) {
  const day = Number(todayIso.slice(8, 10));
  const [y, m] = todayIso.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  return (
    <div className="flex flex-col gap-6">
      {GROUP_META.map((g) => {
        const { spent, allocation } = groupTotals[g.key as "NEEDS" | "WANTS" | "SAVINGS"];
        const projected = day > 0 ? (spent / day) * daysInMonth : 0;
        const scale = Math.max(projected, allocation, spent) * 1.05 || 1;
        const over = projected > allocation;

        return (
          <div key={g.key}>
            <div className="mb-2 flex flex-wrap items-baseline gap-x-4 text-sm">
              <span className="text-lg font-bold text-zinc-900">{g.label}</span>
              <span className="text-zinc-500">
                {currency.format(spent)} spent of {currency.format(allocation)}
              </span>
              <span className={`font-bold ${over ? "text-bad-600" : "text-good-700"}`}>
                pacing to {currency0.format(projected)} by month end
              </span>
            </div>
            <div className="relative h-9 w-full overflow-hidden rounded-xl bg-zinc-100">
              <div
                className="absolute inset-y-0 left-0 rounded-xl"
                style={{ width: `${(projected / scale) * 100}%`, backgroundColor: "#1B4C54" }}
              />
              <div
                className="absolute inset-y-0 left-0 rounded-xl"
                style={{ width: `${(spent / scale) * 100}%`, backgroundColor: "#85C3CE" }}
              />
              <div
                className="absolute inset-y-0 w-0.5 bg-thyme-950"
                style={{ left: `${(allocation / scale) * 100}%` }}
                title="Allocation"
              />
            </div>
          </div>
        );
      })}
      <p className="text-xs text-zinc-400">
        Day {day} of {daysInMonth}. The light bar is spent so far, the dark one the projected
        month-end total, and the vertical line the group&apos;s allocation.
      </p>
    </div>
  );
}
