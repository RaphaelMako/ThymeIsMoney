"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { runSync } from "@/lib/syncClient";
import Button from "./ui/Button";
import ModalShell from "./ui/ModalShell";

/** Ends a bank's connection, or deletes what an already disconnected one left. */
export default function DisconnectBank({
  itemId,
  bank,
  connected,
}: {
  itemId: string;
  bank: string;
  connected: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleteHistory, setDeleteHistory] = useState(!connected);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = useCallback(() => setOpen(false), []);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/plaid/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, deleteHistory }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "That didn't work. Please try again.");
        return;
      }
      setOpen(false);
      // Clears any banner about this bank
      await runSync({ auto: true });
      router.refresh();
    } catch {
      setError("Thyme can't be reached. Check that it's still running.");
    } finally {
      setBusy(false);
    }
  }

  const action = connected ? "Disconnect" : "Delete history";
  const title = connected ? `Disconnect ${bank}?` : `Delete ${bank}'s history?`;

  return (
    <>
      <Button
        onClick={() => {
          setDeleteHistory(!connected);
          setError(null);
          setOpen(true);
        }}
      >
        {action}
      </Button>
      {open && (
        <ModalShell label={title} onClose={close}>
          <h2 className="pr-10 text-2xl font-bold text-thyme-900">{title}</h2>
          {connected ? (
            <>
              <p className="mt-2 text-sm text-zinc-600">
                Thyme will stop getting new transactions, and Plaid will stop charging for this
                connection. To use this bank again, you&apos;d link it from the start.
              </p>
              <fieldset className="mt-5 flex flex-col gap-3">
                <legend className="mb-2 text-sm font-bold text-zinc-700">
                  What should happen to its past transactions?
                </legend>
                <Choice
                  checked={!deleteHistory}
                  onChange={() => setDeleteHistory(false)}
                  title="Keep them"
                  detail="They stay in your budgets and past months. If you link this bank again, delete them first so nothing is counted twice."
                />
                <Choice
                  checked={deleteHistory}
                  onChange={() => setDeleteHistory(true)}
                  title="Delete them"
                  detail="Removes its accounts and transactions from Thyme. This can't be undone."
                />
              </fieldset>
            </>
          ) : (
            <p className="mt-2 text-sm text-zinc-600">
              This removes its accounts and transactions from your budgets and past months. It
              can&apos;t be undone.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm font-bold text-bad-600">
              {error}
            </p>
          )}
          <div className="mt-6 flex gap-3">
            <Button variant="primary" size="md" onClick={confirm} busy={busy} busyLabel="Working…">
              {connected && deleteHistory ? "Disconnect and delete" : action}
            </Button>
            <Button size="md" onClick={close} disabled={busy}>
              Cancel
            </Button>
          </div>
        </ModalShell>
      )}
    </>
  );
}

function Choice({
  checked,
  onChange,
  title,
  detail,
}: {
  checked: boolean;
  onChange: () => void;
  title: string;
  detail: string;
}) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-xl border border-zinc-200 p-4">
      <input type="radio" name="history" checked={checked} onChange={onChange} className="mt-1" />
      <span>
        <span className="block text-sm font-bold text-zinc-900">{title}</span>
        <span className="block text-sm text-zinc-500">{detail}</span>
      </span>
    </label>
  );
}
