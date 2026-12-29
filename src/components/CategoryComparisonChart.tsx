"use client";

import { useMemo, useState } from "react";
import { isOverBudget, type ComparisonRow } from "@/lib/comparison";
import { currency0 } from "@/lib/format";
import { CHART, CHART_OVER } from "@/lib/theme";
import { useCategoryModal } from "./CategoryModal";
import { SegmentedControl } from "./ui/Toggle";

type SeriesKey = "thisMonth" | "monthlyAverage" | "monthlyBudget";
type SortKey = "budgetUsage" | SeriesKey;
type Ticker = "nominal" | "percent";
type View = "soFar" | "upcoming";

const SERIES: { key: SeriesKey; label: string; color: string; over: string }[] = [
  { key: "thisMonth", label: "This Month", color: CHART.spend, over: CHART_OVER.spend },
  { key: "monthlyAverage", label: "Monthly Average", color: CHART.average, over: CHART_OVER.average },
  { key: "monthlyBudget", label: "Monthly Budget", color: CHART.budget, over: CHART_OVER.budget },
];

const SORTS: { key: SortKey; label: string }[] = [
  { key: "budgetUsage", label: "Budget Usage" },
  { key: "thisMonth", label: "This Month" },
  { key: "monthlyAverage", label: "Monthly Average" },
  { key: "monthlyBudget", label: "Monthly Budget" },
];

/** In percent, 100% of budget lands here, leaving headroom for overspending. */
const BUDGET_BAND = 0.72;

/**
 * In dollars, the shortest a category's tallest bar can be. Bars are true to
 * each other within a category; across categories the scale is compressed so
 * rent doesn't flatten coffee.
 */
const MIN_COLUMN_PCT = 40;

/** Floor for a single bar, so a near-zero value doesn't vanish. */
const MIN_BAR_PCT = 3;

/** Narrowest a category can get before the chart scrolls sideways. */
const MIN_COLUMN_W = 116;

const EASE = "420ms cubic-bezier(0.22, 0.61, 0.36, 1)";

export default function CategoryComparisonChart({ rows: soFar }: { rows: ComparisonRow[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("budgetUsage");
  const [ticker, setTicker] = useState<Ticker>("nominal");
  const [view, setView] = useState<View>("soFar");
  const [hovered, setHovered] = useState<string | null>(null);
  const modal = useCategoryModal();

  // With upcoming, this month's bar grows by what's still to come
  const rows = useMemo(
    () =>
      view === "upcoming"
        ? soFar.map((r) => ({ ...r, thisMonth: r.thisMonth + r.upcoming }))
        : soFar.filter((r) => r.thisMonth > 0 || r.monthlyAverage > 0),
    [soFar, view]
  );
  const nothingUpcoming = view === "upcoming" && soFar.every((r) => r.upcoming === 0);

  const hasAnyBudget = rows.some((r) => (r.monthlyBudget ?? 0) > 0);
  const mode: Ticker = hasAnyBudget ? ticker : "nominal";

  const sorted = useMemo(() => {
    // Percent of budget is meaningless without one, so those drop out in % mode
    const visible = mode === "percent" ? rows.filter((r) => (r.monthlyBudget ?? 0) > 0) : [...rows];
    const usage = (r: ComparisonRow) =>
      r.monthlyBudget === undefined ? null : r.thisMonth / Math.max(r.monthlyBudget, 0.01);

    if (sortKey === "budgetUsage") {
      // Furthest under budget on the left, over budget on the right.
      // Categories with no budget can't be ranked, so they trail at the end.
      return visible.sort((a, b) => {
        const [ua, ub] = [usage(a), usage(b)];
        if (ua === null && ub === null) return b.thisMonth - a.thisMonth;
        if (ua === null) return 1;
        if (ub === null) return -1;
        return ua - ub;
      });
    }

    // Value sorts follow the ticker: dollars in $ mode, share of budget in %
    const metric = (r: ComparisonRow) =>
      (r[sortKey] ?? 0) / (mode === "percent" ? r.monthlyBudget! : 1);
    return visible.sort((a, b) => metric(b) - metric(a));
  }, [rows, sortKey, mode]);

  const barHeight = useMemo(() => {
    const tallest = (r: ComparisonRow) =>
      Math.max(r.thisMonth, r.monthlyAverage, r.monthlyBudget ?? 0);
    const max = Math.max(1, ...rows.map(tallest));

    return (row: ComparisonRow, value: number) => {
      if (value <= 0) return 0;
      const share =
        mode === "percent"
          ? Math.min((value / row.monthlyBudget!) * BUDGET_BAND, 1) * 100
          : (value / tallest(row)) *
            (MIN_COLUMN_PCT + (tallest(row) / max) * (100 - MIN_COLUMN_PCT));
      return Math.max(share, MIN_BAR_PCT);
    };
  }, [rows, mode]);

  // Columns keep a stable DOM order and are placed by transform, so a change
  // of sort or mode slides them instead of snapping to a new order.
  const positions = useMemo(() => new Map(sorted.map((r, i) => [r.category, i])), [sorted]);
  const stable = useMemo(
    () => [...sorted].sort((a, b) => a.category.localeCompare(b.category)),
    [sorted]
  );

  if (soFar.length === 0) return null;

  const format = (row: ComparisonRow, key: SeriesKey) => {
    const value = row[key];
    if (value === undefined) return "—";
    if (mode === "nominal") return currency0.format(value);
    return `${Math.round((value / row.monthlyBudget!) * 100)}%`;
  };

  const active = sorted.find((r) => r.category === hovered) ?? null;
  const hiddenCount = rows.length - sorted.length;

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-3">
        <h3 className="text-3xl font-bold text-foreground lg:text-4xl">Category Comparison</h3>

        <div className="flex flex-wrap items-center gap-4">
          {SERIES.map((s) => (
            <span key={s.key} className="flex items-center gap-2 text-sm font-bold text-foreground">
              <span className="h-5 w-5" style={{ backgroundColor: s.color }} />
              {s.label}
            </span>
          ))}
          {view === "upcoming" && (
            <span className="flex items-center gap-2 text-sm font-bold text-foreground">
              <span className="still-to-come h-5 w-5" style={{ backgroundColor: CHART.spend }} />
              Still to Come
            </span>
          )}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-3">
          <SegmentedControl
            value={view}
            onChange={setView}
            options={[
              { key: "soFar", label: "So far", title: "Only what you've spent" },
              { key: "upcoming", label: "With upcoming", title: "Add bills and plans still to come" },
            ]}
          />
          <label className="flex items-center gap-2 text-sm font-bold text-zinc-600">
            Sort
            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="rounded-lg border border-zinc-400 px-2 py-1 text-sm text-foreground"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <SegmentedControl
            value={mode}
            onChange={setTicker}
            options={[
              { key: "nominal", label: "$", title: "Size bars by dollar amount" },
              {
                key: "percent",
                label: "%",
                disabled: !hasAnyBudget,
                title: hasAnyBudget
                  ? "Size bars by percent of budget"
                  : "Set up a budget to compare by percent",
              },
            ]}
          />
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="relative h-80" style={{ minWidth: sorted.length * MIN_COLUMN_W }}>
          {stable.map((row) => {
            const over = isOverBudget(row);
            const needsBudget = row.monthlyBudget === undefined;
            const index = positions.get(row.category) ?? 0;

            return (
              <div
                key={row.category}
                onMouseEnter={() => setHovered(row.category)}
                onMouseLeave={() => setHovered((h) => (h === row.category ? null : h))}
                className="absolute inset-y-0 left-0 flex flex-col focus-within:z-10 hover:z-20"
                style={{
                  width: `${100 / sorted.length}%`,
                  transform: `translateX(${index * 100}%)`,
                  transition: `transform ${EASE}, width ${EASE}`,
                }}
              >
                <button
                  onClick={() => modal?.open(row.category, row.label)}
                  disabled={!modal}
                  onFocus={() => setHovered(row.category)}
                  onBlur={() => setHovered(null)}
                  aria-label={`${row.label}: ${SERIES.map((s) => `${s.label} ${format(row, s.key)}`).join(", ")}${over ? ", over budget" : ""}`}
                  className="flex min-h-0 flex-1 flex-col rounded-xl px-1 transition-colors enabled:cursor-pointer enabled:hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-thyme-700"
                >
                  {/* Top padding keeps room for the "!" over a full-height bar */}
                  <span className="flex min-h-0 w-full flex-1 items-end justify-center gap-[3px] pt-9">
                    {SERIES.filter((s) => row[s.key] !== undefined).map((s) => (
                      <span
                        key={s.key}
                        className="w-[15px] rounded-[10px] shadow-[inset_0_0_15px_rgba(0,0,0,0.25)]"
                        style={{
                          height: `${barHeight(row, row[s.key]!)}%`,
                          backgroundColor: over ? s.over : s.color,
                          transition: `height ${EASE}`,
                        }}
                      >
                        {view === "upcoming" && s.key === "thisMonth" && row.upcoming > 0 && (
                          <span
                            className="still-to-come block w-full rounded-[10px]"
                            style={{ height: `${(row.upcoming / row.thisMonth) * 100}%` }}
                          />
                        )}
                      </span>
                    ))}
                  </span>
                  <span className="mt-2 flex h-11 w-full items-start justify-center text-center text-sm font-bold leading-tight text-[#606060] dark:text-zinc-600">
                    <span className="line-clamp-2">{row.label}</span>
                  </span>
                </button>
                {needsBudget && (
                  <NeedsBudget
                    // Sits just above the taller of the two bars
                    bottom={`calc(3.25rem + (100% - 5.5rem) * ${
                      Math.max(barHeight(row, row.thisMonth), barHeight(row, row.monthlyAverage)) / 100
                    } + 6px)`}
                    alignRight={index > sorted.length / 2}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex min-h-8 flex-wrap items-center gap-x-6 gap-y-1 text-sm">
        {active ? (
          <>
            <span className="font-bold text-zinc-900">{active.label}</span>
            {SERIES.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5 text-zinc-600">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: isOverBudget(active) ? s.over : s.color }}
                />
                {s.label}
                <span className="font-bold text-zinc-900">{format(active, s.key)}</span>
              </span>
            ))}
            {view === "upcoming" && active.upcoming > 0 && (
              <span className="text-zinc-600">
                including{" "}
                <span className="font-bold text-zinc-900">{currency0.format(active.upcoming)}</span>{" "}
                still to come
              </span>
            )}
          </>
        ) : (
          <p className="text-zinc-500">
            {nothingUpcoming && "No bills or plans are left this month. "}
            Hover a category to see its {mode === "nominal" ? "amounts" : "percent of budget"}. Red
            means it&apos;s over budget this month.
            {hiddenCount > 0 &&
              ` ${hiddenCount} ${hiddenCount === 1 ? "category has" : "categories have"} no budget and can't be shown as a percent.`}
          </p>
        )}
      </div>
    </div>
  );
}

/** The red "!" over a category that hasn't been given a budget. */
function NeedsBudget({ bottom, alignRight }: { bottom: string; alignRight: boolean }) {
  return (
    <span
      tabIndex={0}
      role="img"
      aria-label="This item needs to be given a budget"
      className="group absolute left-1/2 z-10 flex h-6 w-6 -translate-x-1/2 cursor-help items-center justify-center rounded-full bg-red-600 text-sm font-extrabold leading-none text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-thyme-700 focus-visible:ring-offset-1"
      style={{ bottom, transition: `bottom ${EASE}` }}
    >
      !
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 hidden whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-surface shadow-md group-hover:block group-focus:block ${
          alignRight ? "right-8" : "left-8"
        }`}
      >
        This item needs to be given a budget
      </span>
    </span>
  );
}
