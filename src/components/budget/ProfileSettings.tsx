"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProfileSummary, Windfall } from "@/lib/budgetPage";
import type { CategoryNode } from "@/lib/categories";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const TARGETS = [
  { key: "SAVINGS", label: "Extra savings" },
  { key: "NEEDS", label: "Needs" },
  { key: "WANTS", label: "Wants" },
  { key: "CATEGORY", label: "A specific category" },
] as const;

/** Flatten the tree so a windfall can be pointed at any single category. */
function flatten(nodes: CategoryNode[], out: CategoryNode[] = []): CategoryNode[] {
  for (const n of nodes) {
    out.push(n);
    flatten(n.children, out);
  }
  return out;
}

export default function ProfileSettings({
  profile,
  windfall,
  nodes,
}: {
  profile: ProfileSummary;
  windfall: Windfall;
  nodes: CategoryNode[];
}) {
  const router = useRouter();
  const [target, setTarget] = useState(profile.windfallTarget);
  const [categoryId, setCategoryId] = useState(profile.windfallCategoryId ?? "");
  const [busy, setBusy] = useState(false);
  const options = flatten(nodes);

  async function save(nextTarget: string, nextCategory: string) {
    setBusy(true);
    try {
      await fetch("/api/budget", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          windfallTarget: nextTarget,
          windfallCategoryId: nextTarget === "CATEGORY" ? nextCategory || null : null,
        }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl bg-surface p-6 shadow-sm">
      <h3 className="text-xl font-bold text-zinc-900">Unplanned income</h3>
      <p className="mt-1 max-w-3xl text-sm text-zinc-500">
        Anything Thyme sees arriving beyond your declared take-home pay — a gift, a tax refund, a
        government cheque — is treated as a windfall and added to whichever budget you pick here.
        The rule belongs to this profile, so another profile can handle windfalls differently.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {TARGETS.map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setTarget(t.key);
              if (t.key !== "CATEGORY") save(t.key, "");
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
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              if (e.target.value) save("CATEGORY", e.target.value);
            }}
            disabled={busy}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-foreground"
          >
            <option value="">Choose a category…</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <p className="mt-4 text-sm font-bold text-zinc-800">
        {windfall.amount > 0 ? (
          <>
            This month you&apos;ve received{" "}
            <span className="text-good-700">{currency.format(windfall.amount)}</span> beyond your
            take-home pay, going to {windfall.targetLabel}.
          </>
        ) : (
          <span className="font-normal text-zinc-400">
            No unplanned income detected this month.
          </span>
        )}
      </p>
    </section>
  );
}
