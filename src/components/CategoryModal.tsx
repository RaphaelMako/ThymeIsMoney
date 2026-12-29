"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  LIST_RANGES,
  datesInSpan,
  monthTotal,
  monthsInSpan,
  priorMonths,
  priorMonthlyAverage,
  rangeStart,
  type CategoryBudget,
  type CategoryTxn,
  type ListRange,
} from "@/lib/categoryDetail";
import {
  BarsView,
  CumulativeMonthView,
  CumulativeSpanView,
  DailyView,
  HistoryView,
  ICONS,
  MerchantsView,
  ProjectionView,
} from "./CategoryViews";
import { currency, shortDate } from "@/lib/format";
import { isOverBudget } from "@/lib/comparison";
import { CHART, CHART_OVER } from "@/lib/theme";
import ToggleGroup from "./ui/Toggle";
import DataTable from "./ui/DataTable";
import ModalShell from "./ui/ModalShell";

type Target = { category: string; label: string };
type Ctx = { open: (category: string, label: string) => void };

const CategoryModalContext = createContext<Ctx | null>(null);

/** Null when no provider is mounted, so callers can skip the affordance. */
export function useCategoryModal() {
  return useContext(CategoryModalContext);
}

const VIEWS = [
  { key: "bars", label: "Budget, average and spend" },
  { key: "cumulative", label: "Spending over time" },
  { key: "history", label: "Month by month" },
  { key: "merchants", label: "Where it went" },
  { key: "daily", label: "Day by day" },
  { key: "projection", label: "Month-end projection" },
] as const;
type ViewKey = (typeof VIEWS)[number]["key"];

export default function CategoryModalProvider({
  transactions,
  budgets,
  todayIso,
  children,
}: {
  transactions: CategoryTxn[];
  budgets: Record<string, CategoryBudget>;
  todayIso: string;
  children: React.ReactNode;
}) {
  const [target, setTarget] = useState<Target | null>(null);
  const open = useCallback((category: string, label: string) => {
    setTarget({ category, label });
  }, []);
  const value = useMemo(() => ({ open }), [open]);

  return (
    <CategoryModalContext.Provider value={value}>
      {children}
      {target && (
        <CategoryModal
          target={target}
          transactions={transactions}
          categoryBudget={budgets[target.category]}
          todayIso={todayIso}
          onClose={() => setTarget(null)}
        />
      )}
    </CategoryModalContext.Provider>
  );
}

function CategoryModal({
  target,
  transactions,
  categoryBudget,
  todayIso,
  onClose,
}: {
  target: Target;
  transactions: CategoryTxn[];
  categoryBudget?: CategoryBudget;
  todayIso: string;
  onClose: () => void;
}) {
  const budget = categoryBudget?.amount;
  const [view, setView] = useState<ViewKey>("bars");
  const [range, setRange] = useState<ListRange>("month");
  const currentMonth = todayIso.slice(0, 7);

  const categoryTxns = useMemo(
    () =>
      transactions
        .filter((t) => t.categories.includes(target.category))
        .sort((a, b) => (a.date < b.date ? 1 : -1)),
    [transactions, target.category]
  );

  // The range drives every view as well as the list.
  const spanStart = useMemo(() => {
    if (range !== "all") return rangeStart(range, todayIso);
    const earliest = transactions.reduce(
      (min, t) => (t.date < min ? t.date : min),
      `${currentMonth}-01`
    );
    return earliest;
  }, [range, todayIso, transactions, currentMonth]);

  const spanMonths = useMemo(() => monthsInSpan(spanStart, todayIso), [spanStart, todayIso]);
  const spanDates = useMemo(() => datesInSpan(spanStart, todayIso), [spanStart, todayIso]);
  const rangeTxns = useMemo(
    () => categoryTxns.filter((t) => t.date >= spanStart),
    [categoryTxns, spanStart]
  );

  // Averages divide by the whole observation window, not just the months this
  // category appears in, so they agree with the Category Comparison chart.
  const priorMonthKeys = useMemo(
    () => priorMonths(transactions, currentMonth),
    [transactions, currentMonth]
  );

  // In a category's first month there's nothing to average, so it matches this
  // month's spending, as it does in the Category Comparison chart.
  const isNew = !categoryTxns.some((t) => t.date < `${currentMonth}-01`);
  const monthlyAverage =
    isNew && range === "month"
      ? monthTotal(categoryTxns, currentMonth)
      : priorMonthlyAverage(categoryTxns, currentMonth, priorMonthKeys.length);
  const months = spanMonths.length;
  const rangeSpend =
    range === "month"
      ? monthTotal(categoryTxns, currentMonth)
      : Math.round(rangeTxns.reduce((sum, t) => sum + t.amount, 0) * 100) / 100;
  const expected = Math.round(monthlyAverage * months * 100) / 100;
  const budgetForSpan = budget != null ? Math.round(budget * months * 100) / 100 : undefined;

  const hasBudget = budget != null && budget > 0;
  // Red when over budget, as in the Category Comparison chart
  const over =
    categoryBudget !== undefined &&
    isOverBudget({
      group: categoryBudget.group,
      thisMonth: rangeSpend,
      monthlyBudget: budgetForSpan,
    });
  const colorKey: { label: string; color: string }[] = {
    // Named under each bar instead
    bars: [],
    cumulative: [
      { label: "Spent", color: CHART.spend },
      { label: months > 1 ? "Expected pace" : "Average month", color: CHART.average },
      ...(hasBudget ? [{ label: "Budget", color: CHART.budget }] : []),
    ],
    history: [
      { label: "This month", color: CHART.spend },
      { label: "Earlier months", color: CHART.average },
      ...(hasBudget ? [{ label: "Monthly budget", color: CHART.budget }] : []),
    ],
    merchants: [{ label: "Total spent", color: CHART.spend }],
    daily: [{ label: "Spent that day", color: CHART.spend }],
    projection: [
      { label: "Spent so far", color: CHART.spend },
      { label: "Projected", color: CHART.average },
      ...(hasBudget ? [{ label: "Budget", color: CHART.budget }] : []),
    ],
  }[view];

  return (
    <ModalShell
      label={`${target.label} spending detail`}
      onClose={onClose}
      panelClassName="flex max-h-[95vh] max-w-[96rem] flex-col"
    >
      <div className="grid gap-10 overflow-y-auto p-10 md:grid-cols-[1fr_24rem]">
          <div className="flex min-w-0 flex-col">
            <div className="mb-3 flex min-h-5 flex-wrap items-center gap-x-5 gap-y-1">
              {colorKey.map((k) => (
                <span key={k.label} className="flex items-center gap-1.5 text-xs text-zinc-600">
                  <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: k.color }} />
                  {k.label}
                </span>
              ))}
            </div>

            <div className="h-[30rem]">
              {view === "bars" && (
                <BarsView
                  spend={rangeSpend}
                  average={expected}
                  budget={budgetForSpan}
                  months={months}
                  group={categoryBudget?.group}
                  isNew={isNew}
                  colors={over ? CHART_OVER : CHART}
                />
              )}
              {view === "cumulative" &&
                (range === "month" ? (
                  <CumulativeMonthView
                    txns={categoryTxns}
                    todayIso={todayIso}
                    budget={budget}
                    priorMonthKeys={priorMonthKeys}
                  />
                ) : (
                  <CumulativeSpanView
                    txns={rangeTxns}
                    dates={spanDates}
                    expectedTotal={expected}
                    budgetTotal={budgetForSpan}
                  />
                ))}
              {view === "history" && (
                <HistoryView
                  txns={categoryTxns}
                  months={spanMonths}
                  currentMonth={currentMonth}
                  budget={budget}
                />
              )}
              {view === "merchants" && <MerchantsView txns={rangeTxns} />}
              {view === "daily" && <DailyView txns={rangeTxns} dates={spanDates} />}
              {view === "projection" && (
                <ProjectionView txns={categoryTxns} todayIso={todayIso} budget={budget} />
              )}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              {VIEWS.map((v) => (
                <button
                  key={v.key}
                  onClick={() => setView(v.key)}
                  title={v.label}
                  aria-label={v.label}
                  aria-pressed={view === v.key}
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                    view === v.key
                      ? "bg-thyme-800 text-white"
                      : "bg-thyme-50 text-thyme-800 hover:bg-thyme-100"
                  }`}
                >
                  {ICONS[v.key]}
                </button>
              ))}
            </div>
            {view === "projection" && range !== "month" && (
              <p className="mt-3 text-xs text-zinc-400">
                This view always projects the current month, whatever range is selected.
              </p>
            )}
          </div>

          <div className="flex min-w-0 flex-col">
            <h2 className="pr-10 text-right text-5xl font-bold leading-tight text-thyme-900">
              {target.label}
            </h2>

            <ToggleGroup
              options={LIST_RANGES}
              value={range}
              onChange={setRange}
              size="xs"
              className="mt-5 justify-end"
            />

            <p className="mt-3 text-right text-xs text-zinc-500">
              {rangeTxns.length} {rangeTxns.length === 1 ? "transaction" : "transactions"} ·{" "}
              {currency.format(rangeSpend)}
            </p>

            <div className="mt-2 max-h-[34rem] overflow-y-auto">
              <DataTable
                rows={rangeTxns}
                rowKey={(t) => t.id}
                empty="No transactions in this range."
                stickyHeader
                columns={[
                  {
                    key: "name",
                    header: "Name",
                    cell: (t) => (
                      <div className="max-w-40 truncate font-bold text-zinc-800">{t.name}</div>
                    ),
                  },
                  {
                    key: "date",
                    header: "Date",
                    cell: (t) => (
                      <span className="whitespace-nowrap text-zinc-500">{shortDate(t.date)}</span>
                    ),
                  },
                  {
                    key: "cost",
                    header: "Cost",
                    align: "right",
                    cell: (t) => (
                      <span className="whitespace-nowrap text-zinc-700">
                        {currency.format(t.amount)}
                      </span>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
    </ModalShell>
  );
}
