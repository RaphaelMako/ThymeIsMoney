"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Include or exclude one account from budget and spending figures. */
export default function AccountToggle({ id, included }: { id: string; included: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle(next: boolean) {
    setBusy(true);
    try {
      await fetch("/api/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, includedInBudget: next }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <label
      className="flex cursor-pointer items-center gap-2 text-xs text-zinc-500"
      title={included ? "Counted in budgets" : "Not counted in budgets"}
    >
      <input
        type="checkbox"
        checked={included}
        disabled={busy}
        onChange={(e) => toggle(e.target.checked)}
      />
      In budget
    </label>
  );
}
