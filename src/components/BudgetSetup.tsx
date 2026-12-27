"use client";

import { useAppShell } from "./AppShell";
import Button from "./ui/Button";

export default function BudgetSetup({ suggestedIncome }: { suggestedIncome: number | null }) {
  const shell = useAppShell();

  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm">
      <p className="mb-1 text-lg font-bold text-zinc-900">Set up your budget</p>
      <p className="mb-5 max-w-2xl text-base text-zinc-500">
        A 50/30/20 budget splits your monthly take-home pay into needs, wants and savings. Thyme
        divides each share across your spending categories using your own history
        {suggestedIncome
          ? ` — from your deposits, that looks like about $${Math.round(suggestedIncome).toLocaleString()} a month.`
          : "."}
      </p>
      <Button variant="primary" size="lg" onClick={() => shell?.openBudget()} disabled={!shell}>
        Create a budget
      </Button>
    </div>
  );
}
