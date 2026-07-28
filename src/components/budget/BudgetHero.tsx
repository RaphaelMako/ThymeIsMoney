"use client";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export type HeroPair = { label: string; spent: number; budget: number; color: string };

/**
 * Paired Spent/Budget columns per group, plus the total, with the remaining
 * amount called out above each pair.
 */
export default function BudgetHero({ pairs, name }: { pairs: HeroPair[]; name: string }) {
  const total = pairs[pairs.length - 1];
  const left = total ? total.budget - total.spent : 0;
  const under = left >= 0;
  const max = Math.max(1, ...pairs.flatMap((p) => [p.spent, p.budget]));

  return (
    <section className="relative overflow-hidden bg-thyme-900 pb-0 pt-10">
      <div className="mx-auto flex w-[92%] items-end gap-6">
        <div className="relative z-10 mb-6 shrink-0">
          <h1 className="text-3xl font-bold text-white/90">Good Morning {name}</h1>
          <p
            className={`mt-1 text-5xl font-bold ${under ? "text-green-300" : "text-red-300"}`}
          >
            {currency.format(Math.abs(left))}
          </p>
          <p className={`text-sm font-bold ${under ? "text-green-300" : "text-red-300"}`}>
            {under ? "Under Budget!" : "Over Budget"}
          </p>
        </div>

        <div className="flex flex-1 items-end justify-end gap-3">
          {pairs.map((pair) => {
            const remaining = pair.budget - pair.spent;
            return (
              <div key={pair.label} className="flex items-end gap-1.5">
                <Column
                  caption="Spent"
                  value={pair.spent}
                  max={max}
                  color="#85C3CE"
                  note={`${currency.format(Math.abs(remaining))} ${remaining >= 0 ? "left" : "over"}`}
                />
                <Column
                  caption={`${pair.label} Budget`}
                  value={pair.budget}
                  max={max}
                  color={pair.color}
                />
              </div>
            );
          })}
        </div>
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
}: {
  caption: string;
  value: number;
  max: number;
  color: string;
  note?: string;
}) {
  // Floor keeps a zero-spend column readable rather than invisible
  const height = Math.max((value / max) * 240, 40);

  return (
    <div className="flex w-24 flex-col items-center">
      {note && <p className="mb-2 whitespace-nowrap text-xs font-bold text-white">{note}</p>}
      <div
        title={`${caption}: ${currency.format(value)}`}
        className="flex w-full items-end justify-center rounded-t-[2rem] pb-3"
        style={{ height, backgroundColor: color }}
      >
        <span className="px-1 text-center text-[11px] font-bold leading-tight text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.45)]">
          {caption}
        </span>
      </div>
    </div>
  );
}
