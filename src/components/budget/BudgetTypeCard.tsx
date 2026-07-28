"use client";

import { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { GROUP_META } from "@/lib/categories";
import type { Split } from "./SplitSlider";

const STORAGE_KEY = "thyme.hideBudgetTypeSummary";

export default function BudgetTypeCard({ split }: { split: Split }) {
  const [hidden, setHidden] = useState<boolean | null>(null);

  // Read after mount so the server and client markup agree
  useEffect(() => {
    setHidden(window.localStorage.getItem(STORAGE_KEY) === "1");
  }, []);

  const hide = () => {
    window.localStorage.setItem(STORAGE_KEY, "1");
    setHidden(true);
  };
  const show = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setHidden(false);
  };

  const data = [
    { ...GROUP_META[0], value: split.needs },
    { ...GROUP_META[1], value: split.wants },
    { ...GROUP_META[2], value: split.savings },
  ];

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <h2 className="text-4xl font-bold text-thyme-900">Budget Type: 50/30/20 Split</h2>
        <button
          title="Other budget formats are coming — 50/30/20 is the only one for now"
          disabled
          className="ml-auto rounded-full bg-thyme-800 px-4 py-1.5 text-xs font-bold text-white opacity-50"
        >
          More Budget Types
        </button>
      </div>

      {hidden ? (
        <button onClick={show} className="text-sm text-thyme-700 hover:underline">
          Show the 50/30/20 summary again.
        </button>
      ) : (
        <>
          <div className="grid items-center gap-8 md:grid-cols-[1fr_20rem]">
            <p className="max-w-2xl text-base font-bold leading-relaxed text-zinc-800">
              The 50/30/20 budget plan is based around the idea that you split your take-home
              income three ways. 50% goes towards your needs — groceries, rent, bill payments and
              the like. 30% goes to your wants — movies, drinks, games. The remaining 20% goes into
              savings. Treat it as a rough guide: some people prefer 50/25/25, and if you&apos;re
              really looking to save you may go further, to something like 30/30/40. Whatever
              you&apos;re capable of, the point is that dividing your income into these broad
              groups gives you a basis for budgeting and saving.
            </p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="value"
                    nameKey="label"
                    innerRadius="55%"
                    outerRadius="95%"
                    paddingAngle={1}
                    isAnimationActive={false}
                    labelLine={false}
                    // Place each label at the middle of its own ring segment
                    label={({ cx, cy, midAngle, innerRadius, outerRadius, value }) => {
                      const radius =
                        Number(innerRadius) + (Number(outerRadius) - Number(innerRadius)) / 2;
                      const rad = -Number(midAngle) * (Math.PI / 180);
                      return (
                        <text
                          x={Number(cx) + radius * Math.cos(rad)}
                          y={Number(cy) + radius * Math.sin(rad)}
                          fill="#ffffff"
                          fontSize={15}
                          fontWeight={700}
                          textAnchor="middle"
                          dominantBaseline="central"
                        >
                          {`${Math.round(Number(value) * 100)}%`}
                        </text>
                      );
                    }}
                  >
                    {data.map((d) => (
                      <Cell key={d.key} fill={d.color} stroke="none" />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <button onClick={hide} className="mt-2 text-sm text-thyme-700 hover:underline">
            Click here to hide this summary in the future.
          </button>
        </>
      )}
    </section>
  );
}
