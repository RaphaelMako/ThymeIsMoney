"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { runSync } from "@/lib/syncClient";
import Button, { type ButtonSize } from "./ui/Button";

export default function SyncButton({
  label = "Sync transactions",
  size = "md",
}: {
  label?: string;
  size?: ButtonSize;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleSync() {
    setBusy(true);
    try {
      // Problems show in the bank banner
      await runSync();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" size={size} onClick={handleSync} busy={busy} busyLabel="Syncing…">
      {label}
    </Button>
  );
}
