"use client";

import { useSyncExternalStore } from "react";
import type { BankProblem } from "./bankProblems";

/**
 * One place for the browser to start a sync and learn how it went, shared by
 * the background sync, the Sync button and the bank banner. Module scope keeps
 * the result while moving between pages.
 */
type State = {
  problems: BankProblem[];
  /** The request itself failed, so there's no per-bank detail. */
  unavailable: boolean;
};

const EMPTY: State = { problems: [], unavailable: false };
let state = EMPTY;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSyncState(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY
  );
}

/** Returns true when a bank was synced, so the page has new data to show. */
export async function runSync({ auto = false } = {}): Promise<boolean> {
  let synced = false;
  try {
    const res = await fetch(`/api/plaid/sync${auto ? "?auto=1" : ""}`, { method: "POST" });
    if (!res.ok) throw new Error(`Sync returned ${res.status}`);
    const data = (await res.json()) as { synced: number; problems: BankProblem[] };
    synced = data.synced > 0;
    state = { problems: data.problems, unavailable: false };
  } catch {
    // A background check tries again by itself; only a sync the user asked for
    // needs to say it didn't work
    state = { ...state, unavailable: !auto };
  }
  listeners.forEach((listener) => listener());
  return synced;
}
