"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { GROUP_SHARE } from "@/lib/budget";

type Ctx = { openBudget: () => void };
const AppShellContext = createContext<Ctx | null>(null);

/** Null when no shell is mounted, so callers can skip the affordance. */
export function useAppShell() {
  return useContext(AppShellContext);
}

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const GROUPS = [
  { key: "NEEDS", label: "Needs", blurb: "Rent, groceries, transport, bills", color: "#396e77" },
  { key: "WANTS", label: "Wants", blurb: "Eating out, entertainment, travel", color: "#5c7f46" },
  { key: "SAVINGS", label: "Savings", blurb: "Transfers to savings and investments", color: "#7c3f4e" },
] as const;

export default function AppShell({
  monthlyIncome,
  children,
}: {
  monthlyIncome: number | null;
  children: React.ReactNode;
}) {
  const [navOpen, setNavOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);

  const openBudget = useCallback(() => {
    setNavOpen(false);
    setBudgetOpen(true);
  }, []);
  const value = useMemo(() => ({ openBudget }), [openBudget]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setNavOpen(false);
      setBudgetOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <AppShellContext.Provider value={value}>
      <button
        onClick={() => setNavOpen(true)}
        aria-label="Open menu"
        className="fixed left-5 top-5 z-40 flex h-11 w-11 items-center justify-center rounded-full text-white/90 backdrop-blur-sm transition-colors hover:bg-white/15 hover:text-white"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          className="h-6 w-6"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} onBudget={openBudget} />
      {budgetOpen && (
        <BudgetEditor currentIncome={monthlyIncome} onClose={() => setBudgetOpen(false)} />
      )}

      {children}
    </AppShellContext.Provider>
  );
}

function Sidebar({
  open,
  onClose,
  onBudget,
}: {
  open: boolean;
  onClose: () => void;
  onBudget: () => void;
}) {
  const itemClass =
    "flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-base font-bold text-thyme-900 transition-colors hover:bg-thyme-50";

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <nav
        aria-label="Main"
        aria-hidden={!open}
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-6 py-6">
          <span className="text-2xl font-bold text-thyme-900">Thyme</span>
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-8 w-8 items-center justify-center rounded-full text-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            ×
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-1 px-3">
          <Link href="/" onClick={onClose} className={itemClass}>
            Dashboard
          </Link>
          <Link href="/budget" onClick={onClose} className={itemClass}>
            Budget
          </Link>
          <button onClick={onBudget} className={itemClass} disabled={!open}>
            Income &amp; split
          </button>
          <Link href="/#accounts" onClick={onClose} className={itemClass}>
            Accounts
          </Link>
          <Link href="/#past-months" onClick={onClose} className={itemClass}>
            Past months
          </Link>
        </div>

        <div className="px-3 pb-6">
          <button
            onClick={() => signOut({ redirectTo: "/login" })}
            disabled={!open}
            className="w-full rounded-xl px-4 py-3 text-left text-base font-bold text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800"
          >
            Sign out
          </button>
        </div>
      </nav>
    </>
  );
}

function BudgetEditor({
  currentIncome,
  onClose,
}: {
  currentIncome: number | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [income, setIncome] = useState(currentIncome ? String(Math.round(currentIncome)) : "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const parsed = Number(income);
  const valid = Number.isFinite(parsed) && parsed > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlyIncome: parsed }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Failed to save budget.");
        return;
      }
      router.refresh();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Budget"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl overflow-hidden rounded-3xl bg-white p-8 shadow-2xl"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-full text-2xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
        >
          ×
        </button>

        <h2 className="text-3xl font-bold text-thyme-900">
          {currentIncome ? "Edit your budget" : "Create your budget"}
        </h2>
        <p className="mt-2 text-base text-zinc-500">
          A 50/30/20 budget splits your monthly take-home pay into needs, wants and savings. Thyme
          divides each share across your spending categories using your own history.
        </p>

        <form onSubmit={handleSubmit} className="mt-6">
          <label className="block text-sm font-bold text-zinc-700">
            Monthly take-home income
            <div className="relative mt-2">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-zinc-500">
                $
              </span>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                autoFocus
                placeholder="0.00"
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 py-3 pl-9 pr-4 text-lg text-black placeholder-zinc-400 focus:border-thyme-700 focus:outline-none"
              />
            </div>
          </label>

          <div className="mt-6 flex flex-col gap-2">
            {GROUPS.map((g) => (
              <div
                key={g.key}
                className="flex items-center justify-between rounded-xl bg-zinc-50 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: g.color }}
                  />
                  <div>
                    <p className="text-base font-bold text-zinc-900">
                      {g.label}{" "}
                      <span className="text-sm font-normal text-zinc-400">
                        {Math.round(GROUP_SHARE[g.key] * 100)}%
                      </span>
                    </p>
                    <p className="text-xs text-zinc-500">{g.blurb}</p>
                  </div>
                </div>
                <p className="text-lg font-bold text-zinc-900">
                  {valid ? currency.format(parsed * GROUP_SHARE[g.key]) : "—"}
                </p>
              </div>
            ))}
          </div>

          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

          <div className="mt-6 flex items-center gap-3">
            <button
              type="submit"
              disabled={busy || !valid}
              className="rounded-xl bg-thyme-800 px-5 py-3 text-base font-bold text-white transition-colors hover:bg-thyme-700 disabled:opacity-50"
            >
              {busy ? "Saving…" : currentIncome ? "Update budget" : "Create budget"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-5 py-3 text-base font-bold text-zinc-500 hover:text-zinc-800"
            >
              Cancel
            </button>
          </div>

          {currentIncome != null && (
            <p className="mt-4 text-xs text-zinc-400">
              Saving replaces your current budget. Past months keep the figures they were
              calculated with.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
