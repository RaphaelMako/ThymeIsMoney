"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { usePlaidLink } from "react-plaid-link";
import { runSync } from "@/lib/syncClient";
import Button, { type ButtonSize, type ButtonVariant } from "./ui/Button";

/** Opens Plaid Link as soon as it's ready. Mounted only while in use. */
function LinkSession({
  token,
  onSuccess,
  onExit,
}: {
  token: string;
  onSuccess: (publicToken: string | null) => void;
  onExit: () => void;
}) {
  const { open, ready } = usePlaidLink({ token, onSuccess, onExit });
  useEffect(() => {
    if (ready) open();
  }, [ready, open]);
  return null;
}

/**
 * Links a new bank, or with an `itemId`, opens an existing one to sign in again
 * or (with `chooseAccounts`) to change which accounts it shares.
 */
export default function PlaidLinkButton({
  itemId,
  chooseAccounts = false,
  label = "Link a bank account",
  busyLabel = "Linking…",
  variant = "primary",
  size = "md",
}: {
  itemId?: string;
  chooseAccounts?: boolean;
  label?: string;
  busyLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/plaid/create-link-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, chooseAccounts }),
      });
      const data = await res.json();
      if (!res.ok || !data.link_token) throw new Error();
      setToken(data.link_token);
    } catch {
      setError("Couldn't reach Plaid. Try again.");
      setBusy(false);
    }
  }

  const finish = useCallback(() => {
    setToken(null);
    setBusy(false);
  }, []);

  const onSuccess = useCallback(
    async (publicToken: string | null) => {
      try {
        // Updating an existing bank keeps its access token
        if (!itemId) {
          const res = await fetch("/api/plaid/exchange-public-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ public_token: publicToken }),
          });
          if (!res.ok) {
            setError("Your bank wasn't saved. Try linking it again.");
            return;
          }
        }
        await runSync();
        router.refresh();
      } finally {
        finish();
      }
    },
    [itemId, router, finish]
  );

  return (
    <>
      <Button variant={variant} size={size} onClick={start} busy={busy} busyLabel={busyLabel}>
        {label}
      </Button>
      {error && <p className="text-sm text-bad-700">{error}</p>}
      {token && <LinkSession token={token} onSuccess={onSuccess} onExit={finish} />}
    </>
  );
}
