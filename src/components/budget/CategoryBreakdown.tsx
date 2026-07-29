"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  GROUP_META,
  isFavourable,
  nodeBudget,
  nodeSpent,
  type BudgetGroupKey,
  type CategoryNode,
} from "@/lib/categories";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default function CategoryBreakdown({
  nodes,
  unplaced,
  allocations,
}: {
  nodes: CategoryNode[];
  unplaced: CategoryNode[];
  allocations: Record<"NEEDS" | "WANTS" | "SAVINGS", number>;
}) {
  return (
    <section>
      <h2 className="mb-6 text-4xl font-bold text-thyme-900">Category Breakdown</h2>
      <div className="flex flex-col gap-10">
        {GROUP_META.map((g) => (
          <GroupTable
            key={g.key}
            group={g.key}
            label={g.label}
            nodes={nodes.filter((n) => n.group === g.key)}
            allocation={allocations[g.key as "NEEDS" | "WANTS" | "SAVINGS"]}
          />
        ))}
        {unplaced.length > 0 && (
          <GroupTable group="OTHER" label="Other" nodes={unplaced} allocation={0} />
        )}
      </div>
    </section>
  );
}

function GroupTable({
  group,
  label,
  nodes,
  allocation,
}: {
  group: BudgetGroupKey;
  label: string;
  nodes: CategoryNode[];
  allocation: number;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const isSavings = group === "SAVINGS";
  const allocated = useMemo(() => nodes.reduce((s, n) => s + nodeBudget(n), 0), [nodes]);
  const spent = useMemo(() => nodes.reduce((s, n) => s + nodeSpent(n), 0), [nodes]);
  const unallocated = allocation - allocated;
  const pctOfSpend = allocation > 0 ? (spent / allocation) * 100 : 0;
  // Saving beyond target is a win, so the savings header reads the other way
  const savingsExtra = spent - allocation;
  const headerIsGood = isSavings ? savingsExtra >= 0 : unallocated >= -0.005;

  const toggle = (id: string) =>
    setExpanded((e) => {
      const next = new Set(e);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const rows: { node: CategoryNode; depth: number }[] = [];
  const collect = (list: CategoryNode[], depth: number) => {
    for (const n of list) {
      rows.push({ node: n, depth });
      if (n.children.length > 0 && expanded.has(n.id)) collect(n.children, depth + 1);
    }
  };
  collect(nodes, 0);


  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h3 className="text-2xl font-bold text-zinc-900">{label}</h3>
        <span className="text-sm font-bold text-zinc-400">
          {pctOfSpend.toFixed(1)}% {isSavings ? "of target" : "used"}
        </span>
        {isSavings ? (
          <span className={`text-sm font-bold ${headerIsGood ? "text-good-700" : "text-bad-600"}`}>
            {currency.format(spent)} saved of {currency.format(allocation)}
            {savingsExtra >= 0
              ? ` — ${currency.format(savingsExtra)} additional savings!`
              : ` — ${currency.format(-savingsExtra)} short of target`}
          </span>
        ) : (
          <span className={`text-sm font-bold ${headerIsGood ? "text-zinc-500" : "text-bad-600"}`}>
            {currency.format(allocated)} allocated of {currency.format(allocation)}
            {unallocated >= 0
              ? ` — ${currency.format(unallocated)} unallocated`
              : ` — ${currency.format(-unallocated)} over`}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Link
              href="/budget/setup?tab=amounts"
              className="rounded-full bg-thyme-100 px-4 py-1.5 text-xs font-bold text-thyme-800 hover:bg-thyme-200"
            >
              edit
            </Link>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[32%]" />
            <col className="w-[15%]" />
            <col className="w-[16%]" />
            <col className="w-[15%]" />
            <col className="w-[14%]" />
                  </colgroup>
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
              <th className="py-2 pr-3 font-medium">Category</th>
              <th className="py-2 pr-3 font-medium">Budget</th>
              <th className="py-2 pr-3 font-medium">{isSavings ? "Amount Saved" : "Amount Spent"}</th>
              <th className="py-2 pr-3 font-medium">Budget Left</th>
              <th className="py-2 pr-3 text-right font-medium">Percent Left</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="py-4 text-sm text-zinc-400">
                  No categories in {label} yet.
                </td>
              </tr>
            )}
            {rows.map(({ node, depth }) => {
              const budget = nodeBudget(node);
              const spentHere = nodeSpent(node);
              const left = budget - spentHere;
              const pctLeft = budget > 0 ? (left / budget) * 100 : 0;
              const good = budget > 0 ? isFavourable(group, spentHere, budget) : true;
              const isParent = node.children.length > 0;

              return (
                <tr key={node.id} className="border-b border-zinc-100 last:border-0">
                  <td className="py-2 pr-3" style={{ paddingLeft: depth * 20 }}>
                    <div className="flex items-center gap-1.5">
                      {isParent ? (
                        <button
                          onClick={() => toggle(node.id)}
                          aria-label={expanded.has(node.id) ? "Collapse" : "Expand"}
                          className="text-xs text-zinc-400 hover:text-zinc-700"
                        >
                          {expanded.has(node.id) ? "▾" : "▸"}
                        </button>
                      ) : (
                        <span className="w-3" />
                      )}
                      <span className="font-bold text-zinc-800">{node.name}</span>
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-zinc-700">
                    <>
                        {currency.format(budget)}
                        {isParent && <span className="ml-1 text-xs text-zinc-400">(sum)</span>}
                        {!isParent && node.carry !== 0 && (
                          <span
                            title={`${currency.format(node.baseBudget)} budget ${
                              node.carry > 0 ? "plus" : "minus"
                            } ${currency.format(Math.abs(node.carry))} carried from last month`}
                            className={`ml-1 text-xs ${
                              node.carry > 0 ? "text-good-700" : "text-bad-600"
                            }`}
                          >
                            {node.carry > 0 ? "+" : "−"}
                            {currency.format(Math.abs(node.carry))}
                          </span>
                        )}
                      </>
                  </td>
                  <td className="py-2 pr-3 text-zinc-700">{currency.format(spentHere)}</td>
                  <td className={`py-2 pr-3 font-bold ${good ? "text-zinc-700" : "text-bad-600"}`}>
                    {currency.format(left)}
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center justify-end gap-2">
                      <span className={good ? "text-zinc-600" : "text-bad-600"}>
                        {budget > 0 ? `${pctLeft.toFixed(1)}%` : "—"}
                      </span>
                      <Ring pct={pctLeft} good={good} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Small progress ring: how much of the budget is still available. */
function Ring({ pct, good }: { pct: number; good: boolean }) {
  const clamped = Math.min(Math.max(pct, 0), 100);
  const radius = 7;
  const circumference = 2 * Math.PI * radius;
  const over = pct < 0;

  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5 -rotate-90">
      <circle cx="10" cy="10" r={radius} fill="none" stroke="#e4e4e7" strokeWidth="3" />
      <circle
        cx="10"
        cy="10"
        r={radius}
        fill="none"
        stroke={good ? "#5c7f46" : "#a8565c"}
        strokeWidth="3"
        strokeDasharray={`${(over ? 100 : clamped) * 0.01 * circumference} ${circumference}`}
        strokeLinecap="round"
      />
    </svg>
  );
}
