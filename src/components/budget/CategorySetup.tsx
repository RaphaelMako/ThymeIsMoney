"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GROUP_META, OTHER_META, type BudgetGroupKey } from "@/lib/categories";

export type SetupCategory = {
  id: string;
  name: string;
  group: BudgetGroupKey;
  parentCategoryId: string | null;
  /** Plaid primary, used only by the suggestion button */
  suggestedGroup: BudgetGroupKey | null;
};

export type SetupProfile = { id: string; name: string; isActive: boolean };

const COLUMNS = [...GROUP_META, OTHER_META];

export default function CategorySetup({
  categories,
  profiles,
  activeProfileName,
}: {
  categories: SetupCategory[];
  profiles: SetupProfile[];
  activeProfileName: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<SetupCategory[]>(categories);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  /** Guard against dropping a category into its own subtree. */
  const isDescendant = (candidateId: string, ancestorId: string): boolean => {
    let cursor = items.find((c) => c.id === candidateId);
    while (cursor?.parentCategoryId) {
      if (cursor.parentCategoryId === ancestorId) return true;
      cursor = items.find((c) => c.id === cursor!.parentCategoryId);
    }
    return false;
  };

  function moveToGroup(id: string, group: BudgetGroupKey) {
    setItems((list) =>
      list.map((c) => {
        if (c.id === id) return { ...c, group, parentCategoryId: null };
        // Children follow their parent into the new group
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
          })),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not save your categories.");
        return;
      }
      if (thenGo) router.push(thenGo);
      else router.refresh();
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
        },
      ]);
      setNewName("");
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
        body: JSON.stringify({
          name,
          duplicateFrom: duplicate ? active?.id : undefined,
        }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const unplacedCount = items.filter((c) => c.group === "OTHER").length;

  return (
    <div className="flex flex-1 flex-col bg-zinc-50">
      <header className="bg-thyme-900 px-6 py-12 text-white">
        <div className="mx-auto w-[92%] max-w-[80rem]">
          <Link href="/budget" className="text-sm text-thyme-200 hover:text-white">
            ← Back to budget
          </Link>
          <h1 className="text-inset mt-3 text-5xl font-extrabold">Organise your categories</h1>
          <p className="mt-3 max-w-3xl text-base text-thyme-100">
            Drag each category into Needs, Wants or Savings. Drop one category onto another to
            make it a subcategory. Anything left in Other still counts toward your spending, but
            won&apos;t belong to a group until you place it.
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
          <button
            onClick={() => createProfile(false)}
            disabled={busy}
            className="rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-200"
          >
            New blank profile
          </button>
          <button
            onClick={() => createProfile(true)}
            disabled={busy}
            className="rounded-full bg-zinc-100 px-4 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-200"
          >
            Duplicate “{activeProfileName}”
          </button>

          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={suggestPlacements}
              disabled={busy || unplacedCount === 0}
              className="rounded-full bg-thyme-100 px-4 py-1.5 text-xs font-bold text-thyme-800 hover:bg-thyme-200 disabled:opacity-40"
            >
              Suggest placements
            </button>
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

        {error && <p className="text-sm text-bad-600">{error}</p>}
        {unplacedCount > 0 && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
            {unplacedCount} {unplacedCount === 1 ? "category is" : "categories are"} still in
            Other. Place {unplacedCount === 1 ? "it" : "them"} into Needs, Wants or Savings so
            they count toward your budget.
          </p>
        )}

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
                dropTarget === col.key ? "border-thyme-700 bg-thyme-50" : "border-zinc-200 bg-white"
              }`}
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: col.color }} />
                <h2 className="text-lg font-bold text-zinc-900">{col.label}</h2>
                <span className="ml-auto text-xs text-zinc-400">
                  {items.filter((c) => c.group === col.key).length}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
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

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addCategory();
            }}
            placeholder="New category name"
            className="w-56 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black placeholder-zinc-400"
          />
          <button
            onClick={addCategory}
            disabled={busy || !newName.trim()}
            className="rounded-lg bg-thyme-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            Add category
          </button>
          <p className="text-xs text-zinc-400">
            New categories start in Other and have no transactions until you map them.
          </p>
        </div>
      </main>
    </div>
  );
}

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
