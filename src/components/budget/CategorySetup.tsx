"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GROUP_META, OTHER_META, type BudgetGroupKey } from "@/lib/categories";
import SplitSlider, { type Split } from "./SplitSlider";

export type SetupCategory = {
  id: string;
  name: string;
  group: BudgetGroupKey;
  parentCategoryId: string | null;
  /** Plaid primary, used only by the suggestion button */
  suggestedGroup: BudgetGroupKey | null;
  monthlyLimit: number;
  rolloverEnabled: boolean;
  rolloverCap: number | null;
  rolloverResetMonths: number | null;
};

export type SetupProfile = { id: string; name: string; isActive: boolean };

const TABS = [
  { key: "categories", label: "Categories" },
  { key: "amounts", label: "Budget amounts" },
  { key: "settings", label: "Settings" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const WINDFALL_TARGETS = [
  { key: "SAVINGS", label: "Extra savings" },
  { key: "NEEDS", label: "Needs" },
  { key: "WANTS", label: "Wants" },
  { key: "CATEGORY", label: "A specific category" },
] as const;

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const COLUMNS = [...GROUP_META, OTHER_META];

export default function CategorySetup({
  categories,
  profiles,
  activeProfileName,
  income,
  initialSplit,
  windfallTarget,
  windfallCategoryId,
  initialTab = "categories",
  focusCategoryId,
}: {
  categories: SetupCategory[];
  profiles: SetupProfile[];
  activeProfileName: string;
  income: number;
  initialSplit: Split;
  windfallTarget: string;
  windfallCategoryId: string | null;
  initialTab?: TabKey;
  focusCategoryId?: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [items, setItems] = useState<SetupCategory[]>(categories);
  const [split, setSplit] = useState<Split>(initialSplit);
  const [showAmounts, setShowAmounts] = useState(false);
  const [incomeDraft, setIncomeDraft] = useState(String(Math.round(income)));
  const [target, setTarget] = useState<string>(windfallTarget);
  const [windfallCategory, setWindfallCategory] = useState(windfallCategoryId ?? "");
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const focusRef = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    if (focusCategoryId && tab === "amounts") {
      focusRef.current?.scrollIntoView({ block: "center" });
    }
  }, [focusCategoryId, tab]);

  const childrenOf = useMemo(() => {
    const map = new Map<string, SetupCategory[]>();
    for (const c of items) {
      if (!c.parentCategoryId) continue;
      const list = map.get(c.parentCategoryId) ?? [];
      list.push(c);
      map.set(c.parentCategoryId, list);
    }
    return map;
  }, [items]);

  const topLevel = (group: BudgetGroupKey) =>
    items.filter((c) => c.group === group && !c.parentCategoryId);

  const isDescendant = (candidateId: string, ancestorId: string): boolean => {
    let cursor = items.find((c) => c.id === candidateId);
    while (cursor?.parentCategoryId) {
      if (cursor.parentCategoryId === ancestorId) return true;
      cursor = items.find((c) => c.id === cursor!.parentCategoryId);
    }
    return false;
  };

  const patch = (id: string, changes: Partial<SetupCategory>) =>
    setItems((list) => list.map((c) => (c.id === id ? { ...c, ...changes } : c)));

  function moveToGroup(id: string, group: BudgetGroupKey) {
    setItems((list) =>
      list.map((c) => {
        if (c.id === id) return { ...c, group, parentCategoryId: null };
        if (isDescendant(c.id, id)) return { ...c, group };
        return c;
      })
    );
  }

  function nestUnder(id: string, parentId: string) {
    if (id === parentId || isDescendant(parentId, id)) return;
    const parent = items.find((c) => c.id === parentId);
    if (!parent) return;
    setItems((list) =>
      list.map((c) => {
        if (c.id === id) return { ...c, parentCategoryId: parentId, group: parent.group };
        if (isDescendant(c.id, id)) return { ...c, group: parent.group };
        return c;
      })
    );
  }

  function suggestPlacements() {
    setItems((list) =>
      list.map((c) =>
        c.group === "OTHER" && !c.parentCategoryId && c.suggestedGroup
          ? { ...c, group: c.suggestedGroup }
          : c
      )
    );
  }

  /** One save covers placement, nesting, limits and rollover for every row. */
  async function save(thenGo: string | null) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/budget/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updates: items.map((c) => ({
            id: c.id,
            group: c.group,
            parentCategoryId: c.parentCategoryId,
            monthlyLimit: c.monthlyLimit,
            rolloverEnabled: c.rolloverEnabled,
            rolloverCap: c.rolloverCap,
            rolloverResetMonths: c.rolloverResetMonths,
          })),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not save your changes.");
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      if (thenGo) router.push(thenGo);
      else router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function patchProfile(body: Record<string, unknown>) {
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

  async function addCategory() {
    if (!newName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/budget/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), group: "OTHER" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not add that category.");
        return;
      }
      setItems((list) => [
        ...list,
        {
          id: data.id,
          name: newName.trim(),
          group: "OTHER",
          parentCategoryId: null,
          suggestedGroup: null,
          monthlyLimit: 0,
          rolloverEnabled: false,
          rolloverCap: null,
          rolloverResetMonths: null,
        },
      ]);
      setNewName("");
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

  async function createProfile(duplicate: boolean) {
    const name = window.prompt(
      duplicate ? "Name for the duplicated profile" : "Name for the new profile"
    );
    if (!name) return;
    setBusy(true);
    try {
      const active = profiles.find((p) => p.isActive);
      await fetch("/api/budget/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, duplicateFrom: duplicate ? active?.id : undefined }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function renameProfile() {
    const active = profiles.find((p) => p.isActive);
    if (!active) return;
    const next = window.prompt("Rename this budget profile", active.name);
    if (!next?.trim()) return;
    setBusy(true);
    try {
      await fetch("/api/budget/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: active.id, name: next.trim() }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const unplacedCount = items.filter((c) => c.group === "OTHER").length;
  const allocations: Record<string, number> = {
    NEEDS: income * split.needs,
    WANTS: income * split.wants,
    SAVINGS: income * split.savings,
  };

  // Rows in tree order, so children sit under their parent
  const amountRows: { c: SetupCategory; depth: number }[] = [];
  const collect = (list: SetupCategory[], depth: number) => {
    for (const c of list) {
      amountRows.push({ c, depth });
      collect(childrenOf.get(c.id) ?? [], depth + 1);
    }
  };
  for (const col of COLUMNS) collect(topLevel(col.key as BudgetGroupKey), 0);

  return (
    <div className="flex flex-1 flex-col bg-zinc-50">
      <header className="bg-thyme-900 px-6 py-12 text-white">
        <div className="mx-auto w-[92%] max-w-[80rem]">
          <Link href="/budget" className="text-sm text-thyme-200 hover:text-white">
            ← Back to budget
          </Link>
          <h1 className="text-inset mt-3 text-5xl font-extrabold">Edit your budget</h1>
          <p className="mt-3 max-w-3xl text-base text-thyme-100">
            Everything about this budget is edited here — where each category sits, what it&apos;s
            allowed to spend, and how the split and unplanned income behave. The budget page itself
            stays read-only.
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-[92%] max-w-[80rem] flex-1 flex-col gap-6 py-10">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-zinc-500">
            Profile
            <select
              value={profiles.find((p) => p.isActive)?.id ?? ""}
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
          <button onClick={renameProfile} disabled={busy} className={pill}>
            Rename
          </button>
          <button onClick={() => createProfile(false)} disabled={busy} className={pill}>
            New blank profile
          </button>
          <button onClick={() => createProfile(true)} disabled={busy} className={pill}>
            Duplicate “{activeProfileName}”
          </button>

          <div className="ml-auto flex items-center gap-2">
            {saved && <span className="text-xs font-bold text-good-700">Saved</span>}
            <button
              onClick={() => save(null)}
              disabled={busy}
              className="rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-200"
            >
              Save
            </button>
            <button
              onClick={() => save("/budget")}
              disabled={busy}
              className="rounded-full bg-thyme-800 px-5 py-1.5 text-xs font-bold text-white hover:bg-thyme-700 disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save and continue"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-full px-5 py-2 text-sm font-bold transition-colors ${
                tab === t.key ? "bg-thyme-800 text-white" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && <p className="text-sm text-bad-600">{error}</p>}
        {unplacedCount > 0 && tab === "categories" && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
            {unplacedCount} {unplacedCount === 1 ? "category is" : "categories are"} still in Other.
            Place {unplacedCount === 1 ? "it" : "them"} into Needs, Wants or Savings so they count
            toward your budget.
          </p>
        )}

        {tab === "categories" && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={suggestPlacements}
                disabled={busy || unplacedCount === 0}
                className="rounded-full bg-thyme-100 px-4 py-1.5 text-xs font-bold text-thyme-800 hover:bg-thyme-200 disabled:opacity-40"
              >
                Suggest placements
              </button>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCategory()}
                placeholder="New category name"
                className="w-56 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-black placeholder-zinc-400"
              />
              <button
                onClick={addCategory}
                disabled={busy || !newName.trim()}
                className="rounded-lg bg-thyme-800 px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
              >
                Add category
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {COLUMNS.map((col) => (
                <div
                  key={col.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropTarget(col.key);
                  }}
                  onDragLeave={() => setDropTarget((t) => (t === col.key ? null : t))}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId) moveToGroup(dragId, col.key as BudgetGroupKey);
                    setDragId(null);
                    setDropTarget(null);
                  }}
                  className={`flex min-h-64 flex-col rounded-2xl border-2 p-3 transition-colors ${
                    dropTarget === col.key
                      ? "border-thyme-700 bg-thyme-50"
                      : "border-zinc-200 bg-white"
                  }`}
                >
                  <div className="mb-3 flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: col.color }} />
                    <h2 className="text-lg font-bold text-zinc-900">{col.label}</h2>
                    <span className="ml-auto text-xs text-zinc-400">
                      {items.filter((c) => c.group === col.key).length}
                    </span>
                  </div>
                  <div className="flex max-h-[32rem] flex-col gap-1.5 overflow-y-auto">
                    {topLevel(col.key as BudgetGroupKey).map((c) => (
                      <Chip
                        key={c.id}
                        category={c}
                        depth={0}
                        childrenOf={childrenOf}
                        dragId={dragId}
                        dropTarget={dropTarget}
                        setDragId={setDragId}
                        setDropTarget={setDropTarget}
                        onNest={nestUnder}
                      />
                    ))}
                    {topLevel(col.key as BudgetGroupKey).length === 0 && (
                      <p className="px-2 py-6 text-center text-xs text-zinc-400">
                        Drag categories here
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "amounts" && (
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col className="w-[26%]" />
                <col className="w-[12%]" />
                <col className="w-[16%]" />
                <col className="w-[10%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
                <col className="w-[12%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Group</th>
                  <th className="py-2 pr-3 font-medium">Monthly budget</th>
                  <th className="py-2 pr-3 font-medium">Roll over</th>
                  <th className="py-2 pr-3 font-medium">Cap</th>
                  <th className="py-2 pr-3 font-medium">Expire after</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {amountRows.map(({ c, depth }) => {
                  const hasChildren = (childrenOf.get(c.id) ?? []).length > 0;
                  return (
                    <tr
                      key={c.id}
                      ref={c.id === focusCategoryId ? focusRef : undefined}
                      className={`border-b border-zinc-100 last:border-0 ${
                        c.id === focusCategoryId ? "bg-thyme-50" : ""
                      }`}
                    >
                      <td className="py-2 pr-3" style={{ paddingLeft: depth * 18 }}>
                        <span className="font-bold text-zinc-800">{c.name}</span>
                      </td>
                      <td className="py-2 pr-3">
                        <select
                          value={c.group}
                          onChange={(e) =>
                            moveToGroup(c.id, e.target.value as BudgetGroupKey)
                          }
                          className="w-full rounded-lg border border-zinc-300 px-1 py-1 text-xs text-black"
                        >
                          {COLUMNS.map((col) => (
                            <option key={col.key} value={col.key}>
                              {col.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-3">
                        {hasChildren ? (
                          <span className="text-xs text-zinc-400">sum of children</span>
                        ) : (
                          <div className="relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                              $
                            </span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={c.monthlyLimit || ""}
                              onChange={(e) =>
                                patch(c.id, { monthlyLimit: Number(e.target.value) || 0 })
                              }
                              className="w-full rounded-lg border border-zinc-300 py-1 pl-5 pr-2 text-xs text-black"
                            />
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {!hasChildren && (
                          <input
                            type="checkbox"
                            checked={c.rolloverEnabled}
                            onChange={(e) => patch(c.id, { rolloverEnabled: e.target.checked })}
                            title="Carry a surplus or overspend into next month"
                          />
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {c.rolloverEnabled && !hasChildren && (
                          <input
                            type="number"
                            min={0}
                            placeholder="none"
                            value={c.rolloverCap ?? ""}
                            onChange={(e) =>
                              patch(c.id, {
                                rolloverCap: e.target.value === "" ? null : Number(e.target.value),
                              })
                            }
                            title="Largest balance that can be carried, in either direction"
                            className="w-full rounded-lg border border-zinc-300 px-2 py-1 text-xs text-black"
                          />
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {c.rolloverEnabled && !hasChildren && (
                          <input
                            type="number"
                            min={1}
                            placeholder="never"
                            value={c.rolloverResetMonths ?? ""}
                            onChange={(e) =>
                              patch(c.id, {
                                rolloverResetMonths:
                                  e.target.value === "" ? null : Number(e.target.value),
                              })
                            }
                            title="Wipe an untouched balance after this many idle months"
                            className="w-full rounded-lg border border-zinc-300 px-2 py-1 text-xs text-black"
                          />
                        )}
                      </td>
                      <td className="py-2 text-right">
                        {c.rolloverEnabled && !hasChildren && (
                          <button
                            onClick={() => resetRollover(c.id)}
                            disabled={busy}
                            className="text-xs font-bold text-thyme-700 hover:underline"
                          >
                            reset carry
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-4 flex flex-wrap gap-6 text-sm">
              {GROUP_META.map((g) => {
                const allocated = items
                  .filter((c) => c.group === g.key && (childrenOf.get(c.id) ?? []).length === 0)
                  .reduce((s, c) => s + c.monthlyLimit, 0);
                const over = allocated > allocations[g.key];
                return (
                  <span key={g.key} className={over ? "text-bad-600" : "text-zinc-500"}>
                    <span className="font-bold text-zinc-800">{g.label}:</span>{" "}
                    {currency.format(allocated)} of {currency.format(allocations[g.key])}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {tab === "settings" && (
          <div className="flex flex-col gap-10">
            <section>
              <h2 className="text-2xl font-bold text-thyme-900">Income and split</h2>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-bold text-zinc-700">
                  Monthly take-home
                  <span className="relative">
                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm text-zinc-400">
                      $
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={incomeDraft}
                      onChange={(e) => setIncomeDraft(e.target.value)}
                      onBlur={() => {
                        const v = Number(incomeDraft);
                        if (Number.isFinite(v) && v > 0 && v !== income) {
                          patchProfile({ monthlyIncome: v });
                        }
                      }}
                      className="w-36 rounded-lg border border-zinc-300 py-1.5 pl-5 pr-2 text-sm text-black"
                    />
                  </span>
                </label>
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
              <div className="mt-4">
                <SplitSlider
                  split={split}
                  income={income}
                  showAmounts={showAmounts}
                  onChange={setSplit}
                  onCommit={(next) =>
                    patchProfile({
                      needsPct: next.needs,
                      wantsPct: next.wants,
                      savingsPct: next.savings,
                    })
                  }
                />
                <p className="mt-2 text-sm text-zinc-400">
                  Drag either divider to change the split. Category budgets stay where they are, so
                  a group can end up over or under its new allocation.
                </p>
              </div>
            </section>

            <section>
              <h2 className="text-2xl font-bold text-thyme-900">Unplanned income</h2>
              <p className="mt-1 max-w-3xl text-sm text-zinc-500">
                Anything arriving beyond your declared take-home pay — a gift, a refund, a
                government cheque — is treated as a windfall and added to whichever budget you pick.
                The rule belongs to this profile.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {WINDFALL_TARGETS.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => {
                      setTarget(t.key);
                      if (t.key !== "CATEGORY") patchProfile({ windfallTarget: t.key });
                    }}
                    disabled={busy}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                      target === t.key
                        ? "bg-thyme-800 text-white"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
                {target === "CATEGORY" && (
                  <select
                    value={windfallCategory}
                    onChange={(e) => {
                      setWindfallCategory(e.target.value);
                      if (e.target.value) {
                        patchProfile({
                          windfallTarget: "CATEGORY",
                          windfallCategoryId: e.target.value,
                        });
                      }
                    }}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-black"
                  >
                    <option value="">Choose a category…</option>
                    {items
                      .filter((c) => c.group !== "OTHER")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

const pill =
  "rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-200 disabled:opacity-50";

function Chip({
  category,
  depth,
  childrenOf,
  dragId,
  dropTarget,
  setDragId,
  setDropTarget,
  onNest,
}: {
  category: SetupCategory;
  depth: number;
  childrenOf: Map<string, SetupCategory[]>;
  dragId: string | null;
  dropTarget: string | null;
  setDragId: (id: string | null) => void;
  setDropTarget: (id: string | null) => void;
  onNest: (id: string, parentId: string) => void;
}) {
  const kids = childrenOf.get(category.id) ?? [];
  const isTarget = dropTarget === category.id;

  return (
    <div style={{ marginLeft: depth * 14 }}>
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation();
          setDragId(category.id);
        }}
        onDragEnd={() => {
          setDragId(null);
          setDropTarget(null);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (dragId && dragId !== category.id) setDropTarget(category.id);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (dragId) onNest(dragId, category.id);
          setDragId(null);
          setDropTarget(null);
        }}
        className={`cursor-grab rounded-lg border px-3 py-2 text-sm font-bold transition-colors ${
          isTarget
            ? "border-thyme-700 bg-thyme-100 text-thyme-900"
            : dragId === category.id
              ? "border-zinc-300 bg-zinc-100 text-zinc-400"
              : "border-zinc-200 bg-zinc-50 text-zinc-800 hover:border-zinc-300"
        }`}
      >
        {category.name}
      </div>
      {kids.length > 0 && (
        <div className="mt-1.5 flex flex-col gap-1.5">
          {kids.map((k) => (
            <Chip
              key={k.id}
              category={k}
              depth={depth + 1}
              childrenOf={childrenOf}
              dragId={dragId}
              dropTarget={dropTarget}
              setDragId={setDragId}
              setDropTarget={setDropTarget}
              onNest={onNest}
            />
          ))}
        </div>
      )}
    </div>
  );
}
