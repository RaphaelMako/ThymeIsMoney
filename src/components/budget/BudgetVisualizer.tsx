"use client";

import { useMemo, useState } from "react";
import {
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { monthLabelShort } from "@/lib/categoryDetail";
import { GROUP_META, type BudgetGroupKey } from "@/lib/categories";
import { buildInsights, type FlatCategory } from "@/lib/budgetInsights";

const LINE_COLORS = [
  "#85C3CE",
  "#5c7f46",
  "#a06fa8",
  "#396E77",
  "#c08a3e",
  "#7c3f4e",
  "#4f8f8a",
  "#8f6b4f",
];

type RangeKey = "6m" | "ytd" | "1y" | "all";
const RANGES: { key: RangeKey; label: string }[] = [
  { key: "6m", label: "6 months" },
  { key: "ytd", label: "YTD" },
  { key: "1y", label: "1 year" },
  { key: "all", label: "All" },
];

export default function BudgetVisualizer({
  categories,
  months,
  currentMonth,
}: {
  categories: FlatCategory[];
  months: string[];
  currentMonth: string;
}) {
  const [range, setRange] = useState<RangeKey>("1y");
  const [group, setGroup] = useState<BudgetGroupKey | "ALL">("ALL");
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<string[] | null>(null);

  const budgeted = useMemo(
    () => categories.filter((c) => c.budget > 0).filter((c) => group === "ALL" || c.group === group),
    [categories, group]
  );

  // Build the window from today backwards so each range is visibly different,
  // even where a month has no spending in it.
  const visibleMonths = useMemo(() => {
    const [y, m] = currentMonth.split("-").map(Number);
    const back = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        new Date(Date.UTC(y, m - n + i, 1)).toISOString().slice(0, 7)
      );
    if (range === "ytd") return back(m);
    if (range !== "all") return back(range === "6m" ? 6 : 12);

    // All time reaches back to the first transaction, but never shows a
    // narrower window than the fixed ranges — otherwise picking "All" appears
    // to do nothing when there are only a few months of history.
    const earliest = months[0];
    const twelveBack = back(12)[0];
    const start = earliest && earliest < twelveBack ? earliest : twelveBack;
    const [sy, sm] = start.split("-").map(Number);
    const span = (y - sy) * 12 + (m - sm) + 1;
    return back(span);
  }, [months, range, currentMonth]);

  // Default to the four biggest spenders so the chart stays readable
  const activeIds = useMemo(() => {
    if (selected) return selected.filter((id) => budgeted.some((c) => c.id === id));
    return [...budgeted]
      .sort(
        (a, b) =>
          Object.values(b.monthly).reduce((s, v) => s + v, 0) -
          Object.values(a.monthly).reduce((s, v) => s + v, 0)
      )
      .slice(0, 4)
      .map((c) => c.id);
  }, [budgeted, selected]);

  const active = budgeted.filter((c) => activeIds.includes(c.id));

  const data = useMemo(
    () =>
      visibleMonths.map((month) => {
        const row: Record<string, string | number> = { month, label: monthLabelShort(month) };
        for (const c of active) {
          row[c.id] = Math.round(((c.monthly[month] ?? 0) / c.budget) * 1000) / 10;
        }
        return row;
      }),
    [visibleMonths, active]
  );

  // Always show 50 / 100 / 150; stretch further only when a line runs past it
  const { yMax, yTicks } = useMemo(() => {
    const peak = Math.max(
      150,
      ...data.flatMap((row) =>
        active.map((c) => Number(row[c.id] ?? 0)).filter((v) => Number.isFinite(v))
      )
    );
    const top = Math.ceil(peak / 50) * 50;
    const ticks: number[] = [];
    for (let v = 0; v <= top; v += 50) ticks.push(v);
    return { yMax: top, yTicks: ticks };
  }, [data, active]);

  const insights = useMemo(
    () => buildInsights(budgeted, visibleMonths, currentMonth),
    [budgeted, visibleMonths, currentMonth]
  );

  const toggleCategory = (id: string) =>
    setSelected((prev) => {
      const base = prev ?? activeIds;
      return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    });

  return (
    <section>
      <h2 className="mb-5 text-4xl font-bold text-thyme-900">Budget Visualizer</h2>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {RANGES.map((r) => (
          <Chip key={r.key} active={range === r.key} onClick={() => setRange(r.key)}>
            {r.label}
          </Chip>
        ))}
        <span className="mx-1 h-5 w-px bg-zinc-200" />
        <Chip active={group === "ALL"} onClick={() => setGroup("ALL")}>
          All groups
        </Chip>
        {GROUP_META.map((g) => (
          <Chip key={g.key} active={group === g.key} onClick={() => setGroup(g.key)}>
            {g.label}
          </Chip>
        ))}
        <button
          onClick={() => setShowFilters((s) => !s)}
          className="ml-auto rounded-full bg-thyme-100 px-4 py-1.5 text-xs font-bold text-thyme-800 hover:bg-thyme-200"
        >
          {showFilters ? "Hide categories" : "Add Filters"}
        </button>
      </div>

      {showFilters && (
        <div className="mb-4 flex flex-wrap gap-2 rounded-2xl bg-zinc-50 p-4">
          {budgeted.length === 0 && (
            <p className="text-sm text-zinc-400">No budgeted categories in this group.</p>
          )}
          {budgeted.map((c) => (
            <Chip key={c.id} active={activeIds.includes(c.id)} onClick={() => toggleCategory(c.id)}>
              {c.name}
            </Chip>
          ))}
        </div>
      )}

      <div className="flex gap-6">
        <div className="h-80 min-w-0 flex-1">
        {active.length === 0 ? (
          <p className="flex h-full items-center justify-center text-sm text-zinc-400">
            Pick at least one category to plot.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 12, right: 20, bottom: 4, left: 4 }}>
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "#71717a" }}
                axisLine={{ stroke: "#d4d4d8" }}
                tickLine={false}
                minTickGap={8}
              />
              <YAxis
                tick={{ fontSize: 10, fill: "#71717a" }}
                axisLine={{ stroke: "#d4d4d8" }}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
                width={52}
                domain={[0, yMax]}
                ticks={yTicks}
              />
              <Tooltip
                contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e4e4e7" }}
                formatter={(value, name) => [
                  `${Number(value).toFixed(0)}% of budget`,
                  active.find((c) => c.id === name)?.name ?? String(name),
                ]}
              />
              <ReferenceLine y={50} stroke="#d4d4d8" strokeDasharray="4 4" strokeWidth={1.5} />
              <ReferenceLine y={150} stroke="#d4d4d8" strokeDasharray="4 4" strokeWidth={1.5} />
              <ReferenceLine y={100} stroke="#1B4C54" strokeWidth={2} />
              {active.map((c, i) => (
                <Line
                  key={c.id}
                  type="monotone"
                  dataKey={c.id}
                  stroke={LINE_COLORS[i % LINE_COLORS.length]}
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
        </div>

        <div className="flex w-40 shrink-0 flex-col justify-center gap-2">
          <span className="flex items-center gap-2 text-xs font-bold text-zinc-700">
            <span className="h-0.5 w-4 shrink-0 rounded" style={{ backgroundColor: "#1B4C54" }} />
            Budget (100%)
          </span>
          {active.map((c, i) => (
            <span key={c.id} className="flex items-center gap-2 text-xs text-zinc-600">
              <span
                className="h-0.5 w-4 shrink-0 rounded"
                style={{ backgroundColor: LINE_COLORS[i % LINE_COLORS.length] }}
              />
              <span className="truncate">{c.name}</span>
            </span>
          ))}
        </div>
      </div>

      <Insights insights={insights} />
    </section>
  );
}

function Insights({ insights }: { insights: ReturnType<typeof buildInsights> }) {
  const [showAll, setShowAll] = useState(false);
  if (insights.length === 0) return null;
  const visible = showAll ? insights : insights.slice(0, 3);

  const dot = (tone: string) =>
    tone === "over" ? "bg-bad-600" : tone === "under" ? "bg-amber-500" : tone === "on-track" ? "bg-good-600" : "bg-zinc-400";

  return (
    <div className="mt-6">
      <ul className="flex flex-col gap-2">
        {visible.map((i) => (
          <li key={i.id} className="flex gap-3 text-sm leading-relaxed text-zinc-700">
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dot(i.tone)}`} />
            {i.text}
          </li>
        ))}
      </ul>
      {insights.length > 3 && (
        <button
          onClick={() => setShowAll((s) => !s)}
          className="mt-3 text-sm font-bold text-thyme-800 hover:text-thyme-600"
        >
          {showAll ? "Show fewer insights" : `Load more insights (${insights.length - 3})`}
        </button>
      )}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
        active ? "bg-thyme-800 text-white" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
      }`}
    >
      {children}
    </button>
  );
}
