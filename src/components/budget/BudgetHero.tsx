"use client";

import { GOOD, BAD } from "@/lib/categories";
import { greeting } from "@/lib/greeting";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export type HeroPair = {
  label: string;
  spent: number;
  budget: number;
  spentColor: string;
  budgetColor: string;
  /** "Spent" for most groups, "Saved" for savings. */
  spentLabel?: string;
  /** Savings is favourable when spend is *above* target. */
  favourableWhenOver?: boolean;
};

/**
 * Paired Spent/Budget columns, sized like the dashboard hero and using the
 * same inset headline treatment.
 */
export default function BudgetHero({
  pairs,
  name,
  totalLeft,
}: {
  pairs: HeroPair[];
  name: string;
  totalLeft: number;
}) {
  const under = totalLeft >= 0;
  const max = Math.max(1, ...pairs.flatMap((p) => [p.spent, p.budget]));

  return (
    <section className="flex h-[90vh] min-h-[560px] flex-col bg-thyme-900">
      <div className="mx-auto w-[85%] pt-14">
        <h1 className="text-inset text-4xl font-extrabold md:text-5xl">
          {greeting()} {name}
        </h1>
        <p
          className={`mt-4 text-7xl font-extrabold tracking-tight md:text-8xl ${
            under ? "text-inset-good" : "text-inset-bad"
          }`}
        >
          {currency.format(Math.abs(totalLeft))}
        </p>
        <p
          className="mt-2 text-base font-bold"
          style={{ color: under ? "#b7d6ae" : "#e3b0b3" }}
        >
          {under ? "Under Budget!" : "Over Budget"}
        </p>
      </div>

      <div className="mx-auto flex w-[85%] min-h-0 flex-1 items-end justify-center gap-6 pb-0 pt-8">
        {pairs.map((pair) => {
          const remaining = pair.budget - pair.spent;
          const good = pair.favourableWhenOver ? remaining <= 0 : remaining >= 0;
          return (
            <div key={pair.label} className="flex h-full items-end gap-2">
              <Column
                caption={pair.spentLabel ?? "Spent"}
                value={pair.spent}
                max={max}
                color={pair.spentColor}
                note={`${currency.format(Math.abs(remaining))} ${remaining >= 0 ? "left" : "over"}`}
                noteColor={good ? "#a8d5a2" : "#e6a5a8"}
              />
              <Column
                caption={`${pair.label} Budget`}
                value={pair.budget}
                max={max}
                color={pair.budgetColor}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Column({
  caption,
  value,
  max,
  color,
  note,
  noteColor,
}: {
  caption: string;
  value: number;
  max: number;
  color: string;
  note?: string;
  noteColor?: string;
}) {
  // Share of the available height, with a floor so an empty column still reads
  const pct = Math.max((value / max) * 100, 12);

  return (
    <div className="flex h-full w-28 flex-col justify-end md:w-32">
      {note && (
        <p
          className="mb-3 whitespace-nowrap text-center text-sm font-bold"
          style={{ color: noteColor }}
        >
          {note}
        </p>
      )}
      <div
        title={`${caption}: ${currency.format(value)}`}
        className="flex w-full items-end justify-center rounded-t-[2.5rem] border-4 border-b-0 border-white pb-4"
        style={{ height: `${pct}%`, backgroundColor: color }}
      >
        <span className="px-2 text-center text-xs font-bold leading-tight text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.5)]">
          {caption}
        </span>
      </div>
    </div>
  );
}

export const HERO_COLORS = {
  groupSpent: "#85C3CE",
  groupBudget: "#1B4C54",
  totalSpent: "#8FBF7F",
  totalBudget: "#1E5B33",
  good: GOOD,
  bad: BAD,
};
