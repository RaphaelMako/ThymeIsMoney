"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import type { WeeklyComparison } from "@/lib/insights";
import { currency } from "@/lib/format";
import { axisTick, tooltipStyle } from "@/lib/theme";

export default function SpendingInsightCard({ comparison }: { comparison: WeeklyComparison }) {
  const { points, diff } = comparison;
  const less = diff >= 0;

  return (
    <div className="flex flex-col justify-between gap-2">
      <p className="text-2xl font-bold leading-snug text-zinc-900">
        You&apos;re spending{" "}
        <span className={less ? "text-green-700" : "text-red-600"}>
          {currency.format(Math.abs(diff))} {less ? "less" : "more"}
        </span>{" "}
        than usual
      </p>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 4, right: 18, bottom: 0, left: 18 }}>
            <XAxis
              dataKey="label"
              tick={{ ...axisTick, fontSize: 11 }}
              angle={-45}
              height={40}
              tickMargin={8}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <Tooltip
              formatter={(value, name) => [
                currency.format(Number(value)),
                name === "current" ? "This week" : "Usual",
              ]}
              contentStyle={tooltipStyle}
            />
            <Line
              type="monotone"
              dataKey="usual"
              stroke="var(--line-usual)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="current"
              stroke="var(--line-current)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
