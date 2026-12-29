"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  getNiceTickValues,
} from "recharts";
import type { CategoryOption } from "@/lib/categories";
import { currency, currency0, dayLabel, monthLabel } from "@/lib/format";
import {
  daysInMonth,
  freeToSpend,
  monthOutcome,
  projectMonth,
  type ProjectionMonth,
} from "@/lib/projection";
import { CHART, axisLine, axisTick, tooltipStyle } from "@/lib/theme";
import CategorySelect from "./CategorySelect";
import Button from "./ui/Button";
import ModalShell from "./ui/ModalShell";
import { SegmentedControl } from "./ui/Toggle";
import Widget from "./ui/Widget";

const PLANS = "var(--chart-over-spend)";
const LINE_NAMES: Record<string, string> = {
  actual: "Spent so far",
  expected: "Expected",
  withPlans: "With your plans",
};

/** Where this month or next is heading once bills and plans are counted. */
export default function ProjectedMonth({
  months,
  everyday,
  todayIso,
  categories,
}: {
  months: [ProjectionMonth, ProjectionMonth];
  everyday: number;
  todayIso: string;
  categories: CategoryOption[];
}) {
  const router = useRouter();
  const [which, setWhich] = useState<"this" | "next">("this");
  const [includeEveryday, setIncludeEveryday] = useState(true);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const closeForm = useCallback(() => setAdding(false), []);

  const month = months[which === "this" ? 0 : 1];
  const perDay = includeEveryday ? everyday : 0;
  const points = projectMonth(month, perDay);
  const plans = month.upcoming.filter((u) => u.source === "planned");
  const outcome = monthOutcome(month, perDay);
  const gap = month.budget - outcome;
  const free = freeToSpend(month);
  const daysLeft = daysInMonth(month.month) - Math.max(month.actual.length - 1, 0);
  const name = monthLabel(month.month).split(" ")[0];
  // A refund can take the running total below zero for a while
  const ticks = getNiceTickValues(
    [Math.min(0, ...month.actual), Math.max(month.budget, outcome, ...month.actual)],
    6,
    false
  );

  async function remove(id: string) {
    setRemoving(id);
    setError(null);
    try {
      const res = await fetch(`/api/planned?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setError("That didn't save. Check that Thyme is still running and try again.");
    } finally {
      setRemoving(null);
    }
  }

  const key = [
    ...(month.actual.length > 0 ? [{ label: LINE_NAMES.actual, color: CHART.spend }] : []),
    { label: LINE_NAMES.expected, color: CHART.average },
    ...(plans.length > 0 ? [{ label: LINE_NAMES.withPlans, color: PLANS }] : []),
    { label: "Budget", color: "var(--color-marker)" },
  ];

  return (
    <Widget
      title="Projected Spending"
      controls={
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            value={which}
            onChange={setWhich}
            options={[
              { key: "this", label: "This month" },
              { key: "next", label: "Next month" },
            ]}
          />
          <SegmentedControl
            value={includeEveryday ? "all" : "bills"}
            onChange={(v) => setIncludeEveryday(v === "all")}
            options={[
              {
                key: "all",
                label: "Everything",
                title: "Bills, plans and your usual everyday spending",
              },
              { key: "bills", label: "Bills only", title: "Only bills and things you've planned" },
            ]}
          />
        </div>
      }
      actions={
        <Button variant="quiet" onClick={() => setAdding(true)}>
          Add something planned
        </Button>
      }
    >
      <p className="mb-6 max-w-4xl text-2xl font-bold leading-relaxed text-zinc-900">
        You should finish {name} around {currency0.format(outcome)},{" "}
        <span className={gap >= 0 ? "text-under" : "text-over"}>
          {currency0.format(Math.abs(gap))} {gap >= 0 ? "under" : "over"}
        </span>{" "}
        your {currency0.format(month.budget)} budget.
      </p>

      <div className="grid gap-12 lg:grid-cols-[2fr_1fr]">
        <div>
          <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1">
            {key.map((k) => (
              <span key={k.label} className="flex items-center gap-1.5 text-xs text-zinc-600">
                <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: k.color }} />
                {k.label}
              </span>
            ))}
          </div>
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 10, right: 12, bottom: 4, left: 4 }}>
                <CartesianGrid vertical={false} stroke="var(--color-zinc-200)" />
                <XAxis
                  dataKey="day"
                  tick={axisTick}
                  axisLine={axisLine}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis
                  tick={axisTick}
                  axisLine={axisLine}
                  tickLine={false}
                  tickFormatter={(v) => currency0.format(Number(v))}
                  width={64}
                  ticks={ticks}
                  domain={[ticks[0], ticks[ticks.length - 1]]}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={(day) =>
                    dayLabel(`${month.month}-${String(day).padStart(2, "0")}`)
                  }
                  formatter={(value, key) => [
                    currency.format(Number(value)),
                    LINE_NAMES[String(key)] ?? String(key),
                  ]}
                />
                <ReferenceLine y={month.budget} stroke="var(--color-marker)" strokeWidth={2} />
                {plans.length > 0 && (
                  <Line
                    dataKey="withPlans"
                    stroke={PLANS}
                    strokeWidth={3}
                    strokeDasharray="6 5"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
                <Line
                  dataKey="expected"
                  stroke={CHART.average}
                  strokeWidth={3}
                  strokeDasharray="6 5"
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  dataKey="actual"
                  stroke={CHART.spend}
                  strokeWidth={3}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          {includeEveryday && everyday > 0 && (
            <p className="mt-3 text-sm text-zinc-500">
              Includes about {currency.format(everyday)} a day of everyday spending, your average
              outside bills over the last 90 days.
            </p>
          )}
        </div>

        <div>
          <div className="rounded-3xl bg-surface p-6 shadow-md">
            <p className="text-sm text-zinc-500">
              {free >= 0 ? "Free to spend" : "Over your Needs and Wants budgets by"}
            </p>
            <p className={`mt-1 text-4xl font-extrabold ${free >= 0 ? "text-foreground" : "text-over"}`}>
              {currency.format(Math.abs(free))}
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              {free >= 0
                ? `${currency.format(free / daysLeft)} a day for ${daysLeft} ${daysLeft === 1 ? "day" : "days"}, after bills, plans and your savings target.`
                : `Once ${name}'s bills and plans are paid.`}
            </p>
          </div>

          <h3 className="mb-2 mt-8 text-lg font-bold text-thyme-900">Still to come in {name}</h3>
          {error && (
            <p role="alert" className="mb-2 text-sm font-bold text-bad-600">
              {error}
            </p>
          )}
          {month.upcoming.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No bills or plans left in {name}. Add something planned to see what it would do.
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto">
              {month.upcoming.map((u) => (
                <li
                  key={u.id}
                  className="flex items-center gap-3 border-b border-zinc-100 py-2.5 text-sm last:border-0"
                >
                  <span className="w-14 shrink-0 text-zinc-500">{dayLabel(u.date)}</span>
                  <span className="min-w-0 flex-1 truncate font-bold text-zinc-900">
                    {u.name}
                    {u.source === "planned" && (
                      <span className="ml-2 text-xs font-normal text-zinc-500">Planned</span>
                    )}
                  </span>
                  <span className="text-zinc-900">{currency.format(u.amount)}</span>
                  {u.source === "planned" && (
                    <button
                      onClick={() => remove(u.id)}
                      disabled={removing !== null}
                      aria-label={`Remove ${u.name}`}
                      title="Remove"
                      className="text-bad-600 hover:underline disabled:opacity-50"
                    >
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {adding && (
        <PlannedForm
          categories={categories}
          min={todayIso}
          max={`${months[1].month}-${daysInMonth(months[1].month)}`}
          onAdded={(date) => setWhich(date.startsWith(months[0].month) ? "this" : "next")}
          onClose={closeForm}
        />
      )}
    </Widget>
  );
}

function PlannedForm({
  categories,
  min,
  max,
  onAdded,
  onClose,
}: {
  categories: CategoryOption[];
  min: string;
  max: string;
  onAdded: (date: string) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(min);
  const [categoryId, setCategoryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/planned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, amount: Number(amount), date, categoryId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "That didn't save. Please try again.");
        return;
      }
      router.refresh();
      onAdded(date);
      onClose();
    } catch {
      setError("Thyme can't be reached. Check that it's still running.");
    } finally {
      setBusy(false);
    }
  }

  const label = "block text-sm font-bold text-zinc-700";
  const field =
    "mt-2 w-full rounded-lg border border-zinc-300 bg-surface px-3 py-2.5 text-base font-normal text-foreground";

  return (
    <ModalShell label="Add something planned" onClose={onClose}>
      <h2 className="pr-10 text-2xl font-bold text-thyme-900">Add something planned</h2>
      <p className="mt-1 text-sm text-zinc-500">
        See what it does to your month before you spend it. It drops off once the day has passed.
      </p>
      <form onSubmit={submit} className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className={`${label} sm:col-span-2`}>
          What is it?
          <input
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Concert ticket"
            className={field}
          />
        </label>
        <label className={label}>
          Amount
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className={field}
          />
        </label>
        <label className={label}>
          Date
          <input
            required
            type="date"
            min={min}
            max={max}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={field}
          />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Category
          <CategorySelect
            value={categoryId}
            onChange={setCategoryId}
            categories={categories}
            className={field}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm font-bold text-bad-600 sm:col-span-2">
            {error}
          </p>
        )}
        <div>
          <Button
            type="submit"
            variant="primary"
            size="md"
            busy={busy}
            busyLabel="Adding…"
            disabled={!name.trim() || !(Number(amount) > 0) || !date || !categoryId}
          >
            Add
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
