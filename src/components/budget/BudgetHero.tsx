import { currency } from "@/lib/format";
import HeroShell from "../HeroShell";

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

/** Lighter than GOOD/BAD, which are tuned for white backgrounds, not the hero tint. */
const NOTE_GOOD = "#a8d5a2";
const NOTE_BAD = "#e6a5a8";

/** Paired Spent/Budget columns, filling the hero beneath the headline figure. */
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
    <HeroShell
      name={name}
      figure={currency.format(Math.abs(totalLeft))}
      caption={under ? "Under Budget!" : "Over Budget"}
      tone={under ? "good" : "bad"}
    >
      <div className="mx-auto flex min-h-0 w-[85%] flex-1 items-end justify-center gap-6 pb-0 pt-8">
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
                noteColor={good ? NOTE_GOOD : NOTE_BAD}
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
    </HeroShell>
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
