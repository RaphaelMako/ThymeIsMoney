import type { BudgetGroupKey } from "./categories";
import { currency } from "./format";

/** A run of text, coloured when it carries good or bad news. */
export type SummaryPart = { text: string; tone?: "good" | "bad" };

/**
 * The sentence beside the category pop-up's first graph. The usual month and
 * the current period are judged separately and then joined, so a good average
 * never hides an overspent month.
 */
export function budgetSummary({
  spend,
  average,
  budget,
  months,
  group,
  isNew,
}: {
  spend: number;
  average: number;
  budget?: number;
  /** How many months the figures cover. */
  months: number;
  group?: BudgetGroupKey;
  /** No earlier months, so there is no average to speak of. */
  isNew: boolean;
}): SummaryPart[] {
  const single = months === 1;
  const period = single ? "this month" : `over these ${months} months`;
  const Period = period[0].toUpperCase() + period.slice(1);
  const money = (n: number) => currency.format(Math.abs(n));

  if (budget == null) {
    return [
      {
        text: `This category has no budget yet. ${Period} you ${single ? "have spent" : "spent"} ${money(spend)}${
          isNew ? "." : `, and you would usually spend ${money(average)}.`
        }`,
      },
    ];
  }

  // Cents can drift when a budget is multiplied over several months
  const above = (value: number) => value > budget + 0.005;

  if (group === "SAVINGS") {
    const short = budget - spend > 0.005;
    return [
      { text: `${Period} you have saved ${money(spend)}, ` },
      short
        ? { text: `${money(budget - spend)} short of`, tone: "bad" }
        : above(spend)
          ? { text: `${money(spend - budget)} more than`, tone: "good" }
          : { text: "exactly", tone: "good" },
      { text: " your target." },
    ];
  }

  const now: SummaryPart[] = above(spend)
    ? [
        { text: single ? "you are spending " : "you spent " },
        { text: `${money(spend - budget)} above budget`, tone: "bad" },
        { text: "." },
      ]
    : [
        { text: single ? "you still have " : "you stayed " },
        { text: `${money(budget - spend)} ${single ? "left" : "under budget"}`, tone: "good" },
        { text: single ? " to spend." : "." },
      ];

  if (isNew) return [{ text: `${Period} ` }, ...now];

  const usual: SummaryPart[] = above(average)
    ? [
        { text: "On average you have been going " },
        { text: `${money(average - budget)} over budget`, tone: "bad" },
      ]
    : [
        { text: "On average you have been " },
        { text: "keeping under budget", tone: "good" },
      ];
  const joiner = above(average) === above(spend) ? "and" : "but";

  return [...usual, { text: `, ${joiner} ${period} ` }, ...now];
}
