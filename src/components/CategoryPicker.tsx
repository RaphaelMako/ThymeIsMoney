"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CategoryOption } from "@/lib/categories";
import CategorySelect from "./CategorySelect";
import Button from "./ui/Button";
import ModalShell from "./ui/ModalShell";

/** Dialog for filing a transaction, and usually its whole store, elsewhere. */
export default function CategoryPicker({
  transactionId,
  store,
  current,
  chosenFor,
  categories,
  onClose,
}: {
  transactionId: string;
  store: string;
  /** Null when the transaction has no category of the user's yet. */
  current: string | null;
  /** Whether the user set the current category, and for what. */
  chosenFor: "transaction" | "store" | null;
  categories: CategoryOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(current ?? "");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(request: () => Promise<Response>) {
    setBusy(true);
    setError(null);
    try {
      const res = await request();
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "That didn't save. Please try again.");
        return;
      }
      router.refresh();
      onClose();
    } catch {
      setError("Thyme can't be reached. Check that it's still running.");
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    send(() =>
      fetch("/api/transactions/category", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId, categoryId, remember }),
      })
    );
  const reset = () =>
    send(() =>
      fetch(`/api/transactions/category?id=${encodeURIComponent(transactionId)}`, {
        method: "DELETE",
      })
    );

  return (
    <ModalShell label={`Change category for ${store}`} onClose={onClose}>
      <h2 className="pr-10 text-2xl font-bold text-thyme-900">Change category</h2>
      <p className="mt-1 text-sm text-zinc-500">{store}</p>

      <label className="mt-6 block text-sm font-bold text-zinc-700">
        Category
        <CategorySelect
          value={categoryId}
          onChange={setCategoryId}
          categories={categories}
          className="mt-2 w-full rounded-lg border border-zinc-300 bg-surface px-3 py-2.5 text-base font-normal text-foreground"
        />
      </label>

      <label className="mt-5 flex items-start gap-3 text-sm text-zinc-700">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-thyme-800"
        />
        <span>
          <span className="font-bold">Remember this for {store}</span>
          <span className="mt-0.5 block text-zinc-500">
            {remember
              ? "Covers every past and future transaction from this store, except any you changed on their own."
              : "Only this transaction will change."}
          </span>
        </span>
      </label>

      {error && (
        <p role="alert" className="mt-4 text-sm font-bold text-bad-600">
          {error}
        </p>
      )}

      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          size="md"
          onClick={save}
          busy={busy}
          busyLabel="Saving…"
          disabled={!categoryId}
        >
          Save
        </Button>
        {chosenFor && (
          <Button size="md" onClick={reset} disabled={busy}>
            {chosenFor === "store" ? `Forget my choice for ${store}` : "Undo my change"}
          </Button>
        )}
      </div>
    </ModalShell>
  );
}
