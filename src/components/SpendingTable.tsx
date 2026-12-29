"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CategoryOption } from "@/lib/categories";
import { useCategoryModal } from "./CategoryModal";
import CategoryPicker from "./CategoryPicker";

/** An incoming deposit available to offset an expense. */
export type CreditOption = { id: string; label: string; amount: number };

export type SpendingRow = {
  id: string;
  name: string;
  date: string; // pre-formatted
  category: string;
  /** The user's category id, used to open the category detail modal. */
  categoryKey: string | null;
  /** Set when the user picked the category, for this transaction or its store. */
  chosenFor: "transaction" | "store" | null;
  /** False for rows that don't count as spending, where a category does nothing. */
  canRecategorize: boolean;
  /** An unlinked refund: money back that lowers its category's spending. */
  isRefund: boolean;
  cost: string; // pre-formatted, net of any repayments or refunds
  /** Set only when repayments or refunds reduced the cost, so the original can be shown. */
  grossCost: string | null;
  offsets: { id: string; amount: number; label: string }[];
  description: string | null;
  receipts: number;
  /** share of this month's spending, null for transfers/loan payments */
  percentOfMonthly: number | null;
};

const INITIAL_ROWS = 5;

export default function SpendingTable({
  rows,
  collapsible = true,
  monthHref,
  credits = [],
  categories,
}: {
  rows: SpendingRow[];
  /** When false, every transaction is shown with no expand/collapse toggle. */
  collapsible?: boolean;
  /** When set, a link to that month's summary page sits in the footer. */
  monthHref?: string;
  /** Deposits that can be attached to an expense as a repayment. */
  credits?: CreditOption[];
  /** What a transaction can be filed under. */
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [linking, setLinking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<SpendingRow | null>(null);
  const closePicker = useCallback(() => setEditing(null), []);
  const modal = useCategoryModal();

  async function attach(expenseId: string, creditId: string) {
    setBusy(true);
    try {
      await fetch("/api/transactions/offsets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expenseTransactionId: expenseId, creditTransactionId: creditId }),
      });
      setLinking(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function detach(offsetId: string) {
    setBusy(true);
    try {
      await fetch(`/api/transactions/offsets?id=${encodeURIComponent(offsetId)}`, {
        method: "DELETE",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  const visible = expanded || !collapsible ? rows : rows.slice(0, INITIAL_ROWS);
  const hiddenCount = collapsible ? rows.length - INITIAL_ROWS : 0;

  if (rows.length === 0) {
    return <p className="text-sm text-zinc-500">No transactions this month.</p>;
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-base">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-sm text-zinc-500">
              <th className="px-2.5 py-3 font-medium">Name</th>
              <th className="px-2.5 py-3 font-medium">Date</th>
              <th className="px-2.5 py-3 font-medium">Category</th>
              <th className="px-2.5 py-3 text-right font-medium">Cost</th>
              <th className="px-2.5 py-3 font-medium">Description</th>
              <th className="px-2.5 py-3 text-center font-medium">Receipts</th>
              <th className="whitespace-nowrap px-2.5 py-3 text-right font-medium">% of Month</th>
              {credits.length > 0 && <th className="px-2.5 py-3 font-medium">Repaid or refunded</th>}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id} className="border-b border-zinc-100 last:border-0">
                <td className="max-w-48 truncate px-2.5 py-3 font-medium text-zinc-900">
                  {row.name}
                  {row.isRefund && (
                    <span className="ml-2 text-xs font-normal text-good-700">Refund</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-2.5 py-3 text-zinc-500">{row.date}</td>
                <td className="px-2.5 py-3 capitalize text-zinc-500">
                  {modal && row.categoryKey ? (
                    <button
                      onClick={() => modal.open(row.categoryKey!, row.category)}
                      className="text-left capitalize text-thyme-800 hover:underline"
                    >
                      {row.category}
                    </button>
                  ) : (
                    row.category
                  )}
                  {row.canRecategorize && (
                    <button
                      onClick={() => setEditing(row)}
                      aria-label={`Change category for ${row.name}, ${row.date}`}
                      title="Change category"
                      className="ml-1.5 rounded p-1 align-middle text-zinc-400 hover:bg-zinc-100 hover:text-thyme-800"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M4 20l1-5L16.5 3.5a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L9 19l-5 1z" />
                      </svg>
                    </button>
                  )}
                </td>
                <td className="whitespace-nowrap px-2.5 py-3 text-right font-medium text-zinc-900">
                  {row.grossCost ? (
                    <span title={`${row.grossCost} before money back`}>
                      <span className="mr-1 text-xs font-normal text-zinc-400 line-through">
                        {row.grossCost}
                      </span>
                      {row.cost}
                    </span>
                  ) : (
                    row.cost
                  )}
                </td>
                <td className="max-w-56 truncate px-2.5 py-3 text-zinc-500">
                  {row.description ?? "—"}
                </td>
                <td className="px-2.5 py-3 text-center text-zinc-500">
                  {row.receipts > 0 ? row.receipts : "—"}
                </td>
                <td className="px-2.5 py-3 text-right text-zinc-500">
                  {row.percentOfMonthly != null ? `${row.percentOfMonthly.toFixed(1)}%` : "—"}
                </td>
                {credits.length > 0 && (
                  <td className="px-2.5 py-3 text-sm">
                    {row.offsets.map((o) => (
                      <span key={o.id} className="mr-2 whitespace-nowrap text-zinc-500">
                        {o.label}
                        <button
                          onClick={() => detach(o.id)}
                          disabled={busy}
                          title="Unlink this"
                          className="ml-1 text-bad-600 hover:underline"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    {row.isRefund ? null : linking === row.id ? (
                      <select
                        autoFocus
                        defaultValue=""
                        disabled={busy}
                        onChange={(e) => e.target.value && attach(row.id, e.target.value)}
                        onBlur={() => setLinking(null)}
                        className="rounded-lg border border-zinc-300 px-2 py-1 text-xs text-foreground"
                      >
                        <option value="">Choose a deposit…</option>
                        {credits.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <button
                        onClick={() => setLinking(row.id)}
                        className="whitespace-nowrap text-xs font-bold text-thyme-800 hover:underline"
                      >
                        + link money back
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(hiddenCount > 0 || monthHref) && (
        <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 py-3">
          {hiddenCount > 0 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-base font-bold text-thyme-800 hover:text-thyme-600"
            >
              {expanded ? "Show less" : `Show ${hiddenCount} more`}
            </button>
          )}
          {monthHref && (
            <Link
              href={monthHref}
              className="text-base font-bold text-thyme-800 hover:text-thyme-600"
            >
              Open Month Summary →
            </Link>
          )}
        </div>
      )}
      {editing && (
        <CategoryPicker
          transactionId={editing.id}
          store={editing.name}
          current={editing.categoryKey}
          chosenFor={editing.chosenFor}
          categories={categories}
          onClose={closePicker}
        />
      )}
    </div>
  );
}
