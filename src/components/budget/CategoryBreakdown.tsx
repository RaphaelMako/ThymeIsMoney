"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  GROUP_META,
  isFavourable,
  nodeBudget,
  nodeSpent,
  type BudgetGroupKey,
  type CategoryNode,
} from "@/lib/categories";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

type Draft = {
  name: string;
  budget: string;
  parentId: string | null;
  rolloverEnabled: boolean;
  rolloverCap: string;
  rolloverResetMonths: string;
};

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
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [newName, setNewName] = useState("");

  const isSavings = group === "SAVINGS";
  const allocated = useMemo(() => nodes.reduce((s, n) => s + nodeBudget(n), 0), [nodes]);
  const spent = useMemo(() => nodes.reduce((s, n) => s + nodeSpent(n), 0), [nodes]);
  const unallocated = allocation - allocated;
  const pctOfSpend = allocation > 0 ? (spent / allocation) * 100 : 0;
  // Saving beyond target is a win, so the savings header reads the other way
  const savingsExtra = spent - allocation;
  const headerIsGood = isSavings ? savingsExtra >= 0 : unallocated >= -0.005;

  const startEditing = () => {
    const next: Record<string, Draft> = {};
    const walk = (list: CategoryNode[], parentId: string | null) => {
      for (const n of list) {
        next[n.id] = {
          name: n.name,
          budget: String(n.baseBudget || ""),
          parentId,
          rolloverEnabled: n.rollover.enabled,
          rolloverCap: n.rollover.cap != null ? String(n.rollover.cap) : "",
          rolloverResetMonths:
            n.rollover.resetMonths != null ? String(n.rollover.resetMonths) : "",
        };
        walk(n.children, n.id);
      }
    };
    walk(nodes, null);
    setDrafts(next);
    setExpanded(new Set(nodes.filter((n) => n.children.length > 0).map((n) => n.id)));
    setEditing(true);
  };

  const setDraft = (id: string, patch: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const updates = Object.entries(drafts).map(([id, d]) => ({
        id,
        name: d.name,
        parentCategoryId: d.parentId,
        monthlyLimit: d.budget === "" ? 0 : Number(d.budget),
        rolloverEnabled: d.rolloverEnabled,
        rolloverCap: d.rolloverCap === "" ? null : Number(d.rolloverCap),
        rolloverResetMonths:
          d.rolloverResetMonths === "" ? null : Number(d.rolloverResetMonths),
      }));
      const res = await fetch("/api/budget/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not save changes.");
        return;
      }
      setEditing(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function addCategory() {
    if (!newName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/budget/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), group }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not add that category.");
        return;
      }
      setNewName("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function resetRollover(id: string) {
    setBusy(true);
    try {
      await fetch("/api/budget/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updates: [{ id, resetRolloverNow: true }] }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await fetch(`/api/budget/categories?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setDrafts((d) => {
        const next = { ...d };
        delete next[id];
        return next;
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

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

  const parentOptions = nodes.filter((n) => n.children.length === 0 || true);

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
          {editing ? (
            <>
              <button
                onClick={save}
                disabled={busy}
                className="rounded-full bg-thyme-800 px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save"}
              </button>
              <button
                onClick={() => setEditing(false)}
                className="rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-bold text-zinc-600"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              onClick={startEditing}
              className="rounded-full bg-thyme-100 px-4 py-1.5 text-xs font-bold text-thyme-800 hover:bg-thyme-200"
            >
              edit
            </button>
          )}
        </div>
      </div>

      {error && <p className="mb-2 text-sm text-bad-600">{error}</p>}

      <div className="overflow-x-auto">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[32%]" />
            <col className="w-[15%]" />
            <col className="w-[16%]" />
            <col className="w-[15%]" />
            <col className="w-[14%]" />
            {editing && <col className="w-[8%]" />}
          </colgroup>
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
              <th className="py-2 pr-3 font-medium">Category</th>
              <th className="py-2 pr-3 font-medium">Budget</th>
              <th className="py-2 pr-3 font-medium">{isSavings ? "Amount Saved" : "Amount Spent"}</th>
              <th className="py-2 pr-3 font-medium">Budget Left</th>
              <th className="py-2 pr-3 text-right font-medium">Percent Left</th>
              {editing && <th className="py-2 font-medium" />}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={editing ? 6 : 5} className="py-4 text-sm text-zinc-400">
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
              const draft = drafts[node.id];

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
                      {editing && draft ? (
                        <input
                          value={draft.name}
                          onChange={(e) => setDraft(node.id, { name: e.target.value })}
                          className="w-40 rounded-lg border border-zinc-300 px-2 py-1 text-sm text-black"
                        />
                      ) : (
                        <span className="font-bold text-zinc-800">{node.name}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-zinc-700">
                    {editing && draft && !isParent ? (
                      <div className="relative w-28">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                          $
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={draft.budget}
                          onChange={(e) => setDraft(node.id, { budget: e.target.value })}
                          className="w-full rounded-lg border border-zinc-300 py-1 pl-5 pr-2 text-sm text-black"
                        />
                      </div>
                    ) : (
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
                    )}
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
                  {editing && (
                    <td className="py-2">
                      <div className="flex items-center justify-end gap-2">
                        {draft && depth === 0 && !isParent && (
                          <select
                            value={draft.parentId ?? ""}
                            onChange={(e) => setDraft(node.id, { parentId: e.target.value || null })}
                            title="Nest under another category"
                            className="rounded-lg border border-zinc-300 px-1 py-1 text-xs text-black"
                          >
                            <option value="">Top level</option>
                            {parentOptions
                              .filter((p) => p.id !== node.id)
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  under {p.name}
                                </option>
                              ))}
                          </select>
                        )}
                        {draft && depth > 0 && (
                          <button
                            onClick={() => setDraft(node.id, { parentId: null })}
                            className="text-xs font-bold text-thyme-700 hover:underline"
                          >
                            unnest
                          </button>
                        )}
                        {draft && !isParent && (
                          <label
                            title="Carry this category's surplus or overspend into next month"
                            className="flex items-center gap-1 text-xs text-zinc-500"
                          >
                            <input
                              type="checkbox"
                              checked={draft.rolloverEnabled}
                              onChange={(e) =>
                                setDraft(node.id, { rolloverEnabled: e.target.checked })
                              }
                            />
                            roll
                          </label>
                        )}
                        {draft?.rolloverEnabled && !isParent && (
                          <>
                            <input
                              type="number"
                              min={0}
                              placeholder="cap"
                              title="Largest balance that can be carried, in either direction"
                              value={draft.rolloverCap}
                              onChange={(e) => setDraft(node.id, { rolloverCap: e.target.value })}
                              className="w-16 rounded-lg border border-zinc-300 px-1 py-1 text-xs text-black"
                            />
                            <input
                              type="number"
                              min={1}
                              placeholder="exp"
                              title="Wipe an untouched balance after this many idle months"
                              value={draft.rolloverResetMonths}
                              onChange={(e) =>
                                setDraft(node.id, { rolloverResetMonths: e.target.value })
                              }
                              className="w-14 rounded-lg border border-zinc-300 px-1 py-1 text-xs text-black"
                            />
                            <button
                              onClick={() => resetRollover(node.id)}
                              disabled={busy}
                              title="Set the carried balance back to zero"
                              className="text-xs font-bold text-thyme-700 hover:underline"
                            >
                              reset
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => remove(node.id)}
                          disabled={busy}
                          className="text-xs font-bold text-bad-600 hover:underline disabled:opacity-50"
                        >
                          delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addCategory();
            }}
            placeholder={`New ${label.toLowerCase()} category`}
            className="w-56 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black placeholder-zinc-400"
          />
          <button
            onClick={addCategory}
            disabled={busy || !newName.trim()}
            className="rounded-lg bg-thyme-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            Add category
          </button>
        </div>
      )}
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
