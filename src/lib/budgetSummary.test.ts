import assert from "node:assert/strict";
import { test } from "node:test";
import { budgetSummary } from "./budgetSummary";

const base = { budget: 100, months: 1, group: "WANTS", isNew: false } as const;
const say = (input: Parameters<typeof budgetSummary>[0]) =>
  budgetSummary(input)
    .map((p) => p.text)
    .join("");

test("usually under budget, but over this month", () => {
  assert.equal(
    say({ ...base, average: 60, spend: 128 }),
    "On average you have been keeping under budget, but this month you are spending $28.00 above budget."
  );
});

test("under budget on both counts", () => {
  assert.equal(
    say({ ...base, average: 60, spend: 70 }),
    "On average you have been keeping under budget, and this month you still have $30.00 left to spend."
  );
});

test("usually over budget, but under this month", () => {
  assert.equal(
    say({ ...base, average: 150, spend: 70 }),
    "On average you have been going $50.00 over budget, but this month you still have $30.00 left to spend."
  );
});

test("over budget on both counts", () => {
  assert.equal(
    say({ ...base, average: 150, spend: 128 }),
    "On average you have been going $50.00 over budget, and this month you are spending $28.00 above budget."
  );
});

test("a longer range names its months", () => {
  assert.equal(
    say({ ...base, budget: 600, months: 6, average: 500, spend: 650 }),
    "On average you have been keeping under budget, but over these 6 months you spent $50.00 above budget."
  );
});

test("a first month never mentions an average", () => {
  assert.equal(
    say({ ...base, isNew: true, average: 128, spend: 128 }),
    "This month you are spending $28.00 above budget."
  );
});

test("saving past the target is good news", () => {
  const parts = budgetSummary({ ...base, group: "SAVINGS", average: 50, spend: 120 });
  assert.equal(
    parts.map((p) => p.text).join(""),
    "This month you have saved $120.00, $20.00 more than your target."
  );
  assert.ok(!parts.some((p) => p.tone === "bad"));
});

test("no budget yet", () => {
  assert.equal(
    say({ ...base, budget: undefined, average: 60, spend: 0 }),
    "This category has no budget yet. This month you have spent $0.00, and you would usually spend $60.00."
  );
});
