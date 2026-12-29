"use client";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { BudgetGroupKey } from "@/lib/categories";
import { currency } from "@/lib/format";
import { DASHBOARD_GROUP_COLORS } from "@/lib/theme";
import { useAppShell } from "./AppShell";
import Button from "./ui/Button";
import { SegmentedControl } from "./ui/Toggle";
import Widget from "./ui/Widget";

export type BudgetGroupSummary = {
  group: BudgetGroupKey;
  label: string;
  spent: number;
  /** Bills and plans still to come this month, not in `spent`. */
  upcoming: number;
  /** Null for Other, which never gets a share of income. */
  allocated: number | null;
};

type Source = "spending" | "budget";
type View = "soFar" | "upcoming";
type Unit = "dollars" | "percent";
type Shape = "blocks" | "pie";

type Slice = {
  key: BudgetGroupKey;
  label: string;
  color: string;
  value: number;
  /** The headline figure in the chosen unit. */
  figure: string;
  detail: string;
  /** Dollars and percentages together, for hovering the chart. */
  hover: string[];
  over: boolean;
  /** Share of the block that hasn't been spent yet, from 0 to 1. */
  toCome: number;
};

const percent = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%";

function buildSlices(groups: BudgetGroupSummary[], source: Source, view: View, unit: Unit): Slice[] {
  const withUpcoming = view === "upcoming";
  const spentIn = (g: BudgetGroupSummary) => g.spent + (withUpcoming ? g.upcoming : 0);
  const totalSpent = groups.reduce((sum, g) => sum + spentIn(g), 0);
  const totalBudget = groups.reduce((sum, g) => sum + (g.allocated ?? 0), 0);
  const base = (g: BudgetGroupSummary) => ({
    key: g.group,
    label: g.label,
    color: DASHBOARD_GROUP_COLORS[g.group],
  });

  if (source === "budget") {
    return groups.flatMap((g) => {
      if (g.allocated === null) return [];
      const share = percent(g.allocated, totalBudget);
      const dollars = currency.format(g.allocated);
      return {
        ...base(g),
        value: g.allocated,
        figure: unit === "dollars" ? dollars : share,
        detail: unit === "dollars" ? `${share} of your budget` : dollars,
        hover: [dollars, `${share} of your budget`],
        over: false,
        toCome: 0,
      };
    });
  }

  return groups.map((g) => {
    const spent = spentIn(g);
    const dollars = currency.format(spent);
    const share = `${percent(spent, totalSpent)} of this month's spending`;
    const used =
      g.allocated === null
        ? null
        : `${percent(spent, g.allocated)} of ${g.group === "SAVINGS" ? "target saved" : "budget spent"}`;
    const toCome =
      withUpcoming && g.upcoming > 0 ? `${currency.format(g.upcoming)} still to come` : null;
    const plain =
      unit === "percent"
        ? share
        : g.allocated === null
          ? "not in a group yet"
          : `of ${currency.format(g.allocated)}`;
    return {
      ...base(g),
      value: spent,
      figure:
        unit === "dollars" ? dollars : g.allocated === null ? "No budget" : percent(spent, g.allocated),
      detail: toCome ? `${plain}, ${toCome}` : plain,
      hover: [dollars, ...(toCome ? [toCome] : []), ...(used ? [used] : []), share],
      over: g.group !== "SAVINGS" && g.allocated !== null && spent > g.allocated,
      toCome: withUpcoming && spent > 0 ? g.upcoming / spent : 0,
    };
  });
}

export default function BudgetCard({ groups }: { groups: BudgetGroupSummary[] }) {
  const shell = useAppShell();
  const [source, setSource] = useState<Source>("spending");
  const [view, setView] = useState<View>("soFar");
  const [unit, setUnit] = useState<Unit>("dollars");
  const [shape, setShape] = useState<Shape>("blocks");

  const slices = buildSlices(groups, source, view, unit);
  const upcoming = groups.reduce((sum, g) => sum + g.upcoming, 0);
  const totalSpent =
    groups.reduce((sum, g) => sum + g.spent, 0) + (view === "upcoming" ? upcoming : 0);
  const totalBudget = groups.reduce((sum, g) => sum + (g.allocated ?? 0), 0);
  const total =
    source === "budget"
      ? `${currency.format(totalBudget)} to budget this month`
      : `${currency.format(totalSpent)} ${view === "upcoming" ? "with bills and plans" : "so far"} this month, ${percent(totalSpent, totalBudget)} of your ${currency.format(totalBudget)} budget${
          view === "upcoming" && upcoming === 0 ? ". Nothing else is due" : ""
        }`;

  const controls = (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentedControl
        value={source}
        onChange={setSource}
        options={[
          { key: "spending", label: "Spending", title: "Show what you've spent this month" },
          { key: "budget", label: "Budget", title: "Show what you've budgeted" },
        ]}
      />
      {source === "spending" && (
        <SegmentedControl
          value={view}
          onChange={setView}
          options={[
            { key: "soFar", label: "So far", title: "Only what you've spent" },
            { key: "upcoming", label: "With upcoming", title: "Add bills and plans still to come" },
          ]}
        />
      )}
      <SegmentedControl
        value={unit}
        onChange={setUnit}
        options={[
          { key: "dollars", label: "$", title: "Show dollar amounts" },
          { key: "percent", label: "%", title: "Show percentages" },
        ]}
      />
      <SegmentedControl
        value={shape}
        onChange={setShape}
        options={[
          { key: "blocks", label: <BlocksIcon />, title: "Show as blocks" },
          { key: "pie", label: <PieIcon />, title: "Show as a pie chart" },
        ]}
      />
    </div>
  );

  return (
    <Widget
      title="Budget"
      controls={controls}
      actions={
        shell && (
          <Button variant="quiet" onClick={shell.openBudget}>
            Edit budget
          </Button>
        )
      }
      expanded={() => (
        <>
          <div className="mb-6">{controls}</div>
          <Breakdown slices={slices} total={total} shape={shape} chartHeight="h-[55vh]" />
        </>
      )}
    >
      <Breakdown slices={slices} total={total} shape={shape} chartHeight="h-96" />
    </Widget>
  );
}

/** The same content at two sizes — only the chart's height changes. */
function Breakdown({
  slices,
  total,
  shape,
  chartHeight,
}: {
  slices: Slice[];
  total: string;
  shape: Shape;
  chartHeight: string;
}) {
  const drawn = slices.filter((s) => s.value > 0);

  return (
    <div className="grid items-center gap-x-16 gap-y-10 md:grid-cols-2">
      <div className="px-2">
        {slices.map((s) => (
          <div
            key={s.key}
            className="flex items-center justify-between gap-4 border-b border-zinc-300 py-5"
          >
            <div className="flex items-center gap-3">
              <span className="h-5 w-5 rounded" style={{ backgroundColor: s.color }} />
              <span className="text-3xl font-extrabold text-foreground lg:text-5xl">{s.label}</span>
            </div>
            <div className="text-right">
              <p className={`text-3xl font-extrabold lg:text-5xl ${s.over ? "text-red-700" : "text-foreground"}`}>
                {s.figure}
              </p>
              <p className="text-sm text-zinc-500">{s.detail}</p>
            </div>
          </div>
        ))}
        <p className="pt-4 text-sm font-bold text-zinc-600">{total}</p>
      </div>

      <div className={chartHeight}>
        {drawn.length === 0 ? (
          <p className="flex h-full items-center justify-center text-sm text-zinc-500">
            No spending yet this month.
          </p>
        ) : shape === "blocks" ? (
          <Blocks slices={drawn} />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip
                content={({ active, payload }) =>
                  active && payload?.length ? (
                    <HoverCard slice={payload[0].payload as Slice} />
                  ) : null
                }
              />
              <Pie
                data={drawn}
                dataKey="value"
                nameKey="label"
                innerRadius="55%"
                outerRadius="90%"
                paddingAngle={1}
                isAnimationActive={false}
              >
                {drawn.map((s) => (
                  <Cell key={s.key} fill={s.color} stroke="none" />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

/** A square split into stacked blocks, each as tall as its share. */
function Blocks({ slices }: { slices: Slice[] }) {
  return (
    <div className="mx-auto flex h-full max-w-md flex-col gap-1.5">
      {slices.map((s) => (
        <div
          key={s.key}
          tabIndex={0}
          role="img"
          aria-label={`${s.label}: ${s.hover.join(", ")}`}
          className="group relative min-h-4 basis-0 rounded-[13px] transition-[flex-grow] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-thyme-700 focus-visible:ring-offset-2"
          style={{ flexGrow: s.value, backgroundColor: s.color }}
        >
          {s.toCome > 0 && (
            <div
              className="still-to-come absolute inset-x-0 bottom-0 rounded-[13px]"
              style={{ height: `${s.toCome * 100}%` }}
            />
          )}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 group-hover:block group-focus:block">
            <HoverCard slice={s} />
          </div>
        </div>
      ))}
    </div>
  );
}

function HoverCard({ slice }: { slice: Slice }) {
  return (
    <div className="whitespace-nowrap rounded-lg border border-zinc-200 bg-surface px-4 py-2 text-sm text-zinc-600 shadow-md">
      <p className="font-bold text-zinc-900">
        {slice.label} — {slice.hover[0]}
      </p>
      {slice.hover.slice(1).map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

function BlocksIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-5 w-4" fill="currentColor">
      <rect x="2" y="2" width="12" height="12" rx="2" />
    </svg>
  );
}

function PieIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-5 w-4" fill="currentColor">
      <circle cx="8" cy="8" r="6.5" />
    </svg>
  );
}
