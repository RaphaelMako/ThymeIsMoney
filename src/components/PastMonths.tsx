import Link from "next/link";
import { monthLabel } from "@/lib/format";

/**
 * Links to each past month's summary, newest first. Once they span more than
 * one year they fold up by year, with the latest left open.
 */
export default function PastMonths({ months }: { months: string[] }) {
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  if (years.length < 2) return <MonthGrid months={months} />;

  return (
    <div className="flex flex-col">
      {years.map((year, i) => (
        <details key={year} open={i === 0} className="group border-b border-zinc-300">
          <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg py-4 text-3xl font-bold text-thyme-900 hover:text-thyme-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-thyme-700 [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="text-lg transition-transform group-open:rotate-90">
              ▸
            </span>
            {year}
          </summary>
          <div className="pb-10 pt-4">
            <MonthGrid months={months.filter((m) => m.startsWith(year))} />
          </div>
        </details>
      ))}
    </div>
  );
}

function MonthGrid({ months }: { months: string[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-12 gap-y-8 px-2 sm:grid-cols-3">
      {months.map((month) => (
        <Link
          key={month}
          href={`/month/${month}`}
          className="rounded-[25px] bg-surface px-4 py-6 text-center text-2xl font-extrabold text-thyme-950 shadow-[0_0_12px_2px_rgba(0,0,0,0.25)] lg:text-[32px] transition-colors hover:bg-thyme-50"
        >
          {monthLabel(month)}
        </Link>
      ))}
    </div>
  );
}
