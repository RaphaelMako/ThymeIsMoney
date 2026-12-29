"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { runSync, useSyncState } from "@/lib/syncClient";
import PlaidLinkButton from "./PlaidLinkButton";
import SyncButton from "./SyncButton";

/** How often an open tab asks; the server decides whether a sync is due. */
const CHECK_EVERY_MS = 5 * 60 * 1000;

// Module scope, so moving between pages doesn't ask again each time
let lastCheck = 0;

/**
 * Syncs in the background after sign-in and while the app stays open, and shows
 * a banner when a bank couldn't be updated.
 */
export default function BankStatus() {
  const router = useRouter();
  const { problems, unavailable } = useSyncState();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    async function check() {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck < CHECK_EVERY_MS) return;
      lastCheck = Date.now();
      if (await runSync({ auto: true })) router.refresh();
    }

    void check();
    const timer = setInterval(check, 60 * 1000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);

  if (hidden || (problems.length === 0 && !unavailable)) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-30 mx-auto flex max-w-2xl items-start gap-3 rounded-2xl border border-zinc-200 bg-surface p-4 shadow-xl"
    >
      <ul className="flex min-w-0 flex-1 flex-col gap-3">
        {problems.map((p) => (
          <li key={p.itemId} className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 basis-64 text-sm text-zinc-700">
              {p.reconnect ? (
                <>
                  <strong className="text-zinc-900">{p.bank}</strong> needs you to sign in again. New
                  transactions won&apos;t appear until you do.
                </>
              ) : (
                <>
                  Thyme couldn&apos;t update <strong className="text-zinc-900">{p.bank}</strong>. It
                  will try again in a few minutes.
                </>
              )}
            </p>
            {p.reconnect ? (
              <PlaidLinkButton itemId={p.itemId} label="Reconnect" busyLabel="Reconnecting…" size="sm" />
            ) : (
              <SyncButton label="Try now" size="sm" />
            )}
          </li>
        ))}
        {unavailable && (
          <li className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-zinc-700">Thyme couldn&apos;t sync your banks just now.</p>
            <SyncButton label="Try again" size="sm" />
          </li>
        )}
      </ul>
      <button
        onClick={() => setHidden(true)}
        aria-label="Hide this message"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
      >
        ×
      </button>
    </div>
  );
}
