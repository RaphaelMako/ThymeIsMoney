"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { currency, dayLabel, longDate } from "@/lib/format";
import { monthlyTotal, type Cadence, type RecurringCharge, type RecurringKind } from "@/lib/recurring";
import { useCategoryModal } from "./CategoryModal";
import Button from "./ui/Button";
import DataTable, { type Column } from "./ui/DataTable";
import { SECTION_TITLE } from "./ui/sectionTitle";

export type BillRow = RecurringCharge & {
  category: { id: string; name: string } | null;
  dismissed: boolean;
};

const HOW_OFTEN: Record<Cadence, string> = {
  weekly: "Every week",
  biweekly: "Every 2 weeks",
  monthly: "Every month",
  quarterly: "Every 3 months",
  yearly: "Every year",
};

const SECTIONS: { kind: RecurringKind; title: string; note?: string }[] = [
  { kind: "bill", title: "Bills" },
  { kind: "subscription", title: "Subscriptions" },
  {
    kind: "other",
    title: "Other Repeating Charges",
    note: "Same price at regular times. Hide any that aren't really a commitment.",
  },
  {
    kind: "transfer",
    title: "Regular Transfers",
    note: "Money you move on a schedule. Not included in the total above.",
  },
];

const money = (r: BillRow) => `${r.varies ? "about " : ""}${currency.format(r.amount)}`;

function dueLabel(iso: string, todayIso: string): string {
  const days = Math.round((Date.parse(iso) - Date.parse(todayIso)) / 86_400_000);
  if (days < 0) return `Expected ${dayLabel(iso)}`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return days <= 14 ? `In ${days} days` : dayLabel(iso);
}

export default function BillsClient({ rows, todayIso }: { rows: BillRow[]; todayIso: string }) {
  const router = useRouter();
  const modal = useCategoryModal();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const active = rows.filter((r) => !r.dismissed && !r.ended);
  const ended = rows.filter((r) => !r.dismissed && r.ended);
  const hidden = rows.filter((r) => r.dismissed);
  const costs = active.filter((r) => r.kind !== "transfer");
  const total = monthlyTotal(costs);
  const changes = active.filter((r) => r.priceChange);

  async function setDismissed(key: string, dismissed: boolean) {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch("/api/recurring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, dismissed }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setError("That didn't save. Check that Thyme is still running and try again.");
    } finally {
      setBusy(null);
    }
  }

  const name: Column<BillRow> = {
    key: "name",
    header: "Name",
    width: "26%",
    cell: (r) => <span className="block truncate text-base font-bold text-zinc-900">{r.name}</span>,
  };
  const category: Column<BillRow> = {
    key: "category",
    header: "Category",
    width: "20%",
    cell: (r) =>
      r.category && modal ? (
        <button
          onClick={() => modal.open(r.category!.id, r.category!.name)}
          className="text-left text-thyme-800 hover:underline"
        >
          {r.category.name}
        </button>
      ) : (
        "—"
      ),
  };
  const amount: Column<BillRow> = {
    key: "amount",
    header: "Amount",
    width: "15%",
    align: "right",
    cell: (r) => <span className="font-bold text-zinc-900">{money(r)}</span>,
  };
  const action = (label: string, dismissed: boolean): Column<BillRow> => ({
    key: "action",
    header: <span className="sr-only">Action</span>,
    width: "12%",
    align: "right",
    cell: (r) => (
      <button
        onClick={() => setDismissed(r.key, dismissed)}
        disabled={busy !== null}
        aria-label={`${label}: ${r.name}`}
        className="text-xs font-bold text-thyme-800 hover:underline disabled:opacity-50"
      >
        {label}
      </button>
    ),
  });
  const activeColumns: Column<BillRow>[] = [
    name,
    category,
    {
      key: "often",
      header: "How often",
      width: "14%",
      cell: (r) => <span className="text-zinc-500">{HOW_OFTEN[r.cadence]}</span>,
    },
    {
      key: "next",
      header: "Next due",
      width: "13%",
      cell: (r) => <span className="text-zinc-700">{dueLabel(r.nextDate, todayIso)}</span>,
    },
    amount,
    action("Not a bill", true),
  ];
  const pastColumns = (label: string, dismissed: boolean): Column<BillRow>[] => [
    name,
    category,
    {
      key: "last",
      header: "Last charged",
      width: "27%",
      cell: (r) => <span className="text-zinc-500">{longDate(r.lastDate)}</span>,
    },
    amount,
    action(label, dismissed),
  ];

  return (
    <div className="flex flex-1 flex-col bg-background">
      <header className="bg-thyme-900 px-6 py-14 text-white">
        <div className="mx-auto w-[85%]">
          <h1 className="text-inset text-4xl font-extrabold md:text-5xl">Bills &amp; Subscriptions</h1>
          <p className="text-inset mt-4 text-6xl font-extrabold tracking-tight md:text-7xl">
            {currency.format(total)}
          </p>
          <p className="mt-2 text-base text-thyme-200">
            {costs.length > 0
              ? `a month across ${costs.length} repeating ${costs.length === 1 ? "charge" : "charges"}, or ${currency.format(total * 12)} a year.`
              : "No repeating charges found yet."}
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-[85%] flex-1 flex-col gap-16 py-14">
        {error && (
          <p role="alert" className="font-bold text-bad-600">
            {error}
          </p>
        )}

        {rows.length === 0 && (
          <p className="max-w-2xl text-lg text-zinc-600">
            Thyme finds these on its own once a charge has repeated a few times. Check back after
            your next month of transactions.
          </p>
        )}

        {active.length > 0 && (
          <section>
            <h2 className={`mb-6 ${SECTION_TITLE}`}>Due Next</h2>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {active.slice(0, 4).map((r) => (
                <li key={r.key} className="rounded-3xl bg-surface p-6 shadow-md">
                  <p className="text-sm text-zinc-500">{dueLabel(r.nextDate, todayIso)}</p>
                  <p className="mt-1 truncate text-lg font-bold text-thyme-900">{r.name}</p>
                  <p className="mt-3 text-2xl font-bold text-zinc-900">{money(r)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {changes.length > 0 && (
          <section>
            <h2 className={`mb-6 ${SECTION_TITLE}`}>Price Changes</h2>
            <ul className="flex flex-col gap-3 text-lg font-bold text-zinc-800">
              {changes.map((r) => {
                const { from, to, date } = r.priceChange!;
                const up = to > from;
                return (
                  <li key={r.key}>
                    {r.name} went {up ? "up" : "down"} by{" "}
                    <span className={up ? "text-over" : "text-under"}>
                      {currency.format(Math.abs(to - from))}
                    </span>{" "}
                    on {longDate(date)}, from {currency.format(from)} to {currency.format(to)}.
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {SECTIONS.map(({ kind, title, note }) => {
          const list = active.filter((r) => r.kind === kind);
          return list.length > 0 ? (
            <section key={kind}>
              <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                <h2 className={SECTION_TITLE}>{title}</h2>
                <p className="text-lg font-bold text-zinc-700">
                  {currency.format(monthlyTotal(list))} a month
                </p>
              </div>
              {note && <p className="mb-4 text-sm text-zinc-500">{note}</p>}
              <DataTable columns={activeColumns} rows={list} rowKey={(r) => r.key} />
            </section>
          ) : null;
        })}

        {ended.length > 0 && (
          <Fold
            title={`Probably ended (${ended.length})`}
            note="These used to repeat but haven't charged when expected."
          >
            <DataTable columns={pastColumns("Hide", true)} rows={ended} rowKey={(r) => r.key} />
          </Fold>
        )}
        {hidden.length > 0 && (
          <Fold title={`Hidden (${hidden.length})`} note="Charges you said aren't bills.">
            <DataTable columns={pastColumns("Bring back", false)} rows={hidden} rowKey={(r) => r.key} />
          </Fold>
        )}
      </main>
    </div>
  );
}

function Fold({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <div className="flex flex-wrap items-center gap-4">
        <h2 className="text-2xl font-bold text-thyme-900">{title}</h2>
        <Button onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Hide list" : "Show list"}
        </Button>
      </div>
      <p className="mb-4 mt-1 text-sm text-zinc-500">{note}</p>
      {open && children}
    </section>
  );
}
