import assert from "node:assert/strict";
import { test } from "node:test";
import type { CategoryNode } from "./categories";
import { comparisonRows, isOverBudget } from "./comparison";

const node = (id: string, over: Partial<CategoryNode> = {}): CategoryNode => ({
  id,
  name: id,
  group: "WANTS",
  budget: over.baseBudget ?? 0,
  baseBudget: 0,
  carry: 0,
  rollover: { enabled: false, cap: null, resetMonths: null, resetFrom: null },
  spent: 0,
  children: [],
  ...over,
});

const byId = (nodes: CategoryNode[], spend: Record<string, Record<string, number>>) =>
  new Map(comparisonRows(nodes, spend, "2026-03").map((r) => [r.category, r]));

test("averages divide by every earlier month with activity", () => {
  const rows = byId([node("a"), node("b")], {
    a: { "2026-01": 100, "2026-02": 50, "2026-03": 10 },
    b: { "2026-01": 40 },
  });
  assert.equal(rows.get("a")?.monthlyAverage, 75);
  assert.equal(rows.get("b")?.monthlyAverage, 20);
});

test("a category's first month uses that month as its average", () => {
  const row = byId([node("a"), node("b")], { a: { "2026-03": 30 }, b: { "2026-01": 5 } }).get("a");
  assert.equal(row?.monthlyAverage, 30);
  assert.equal(row?.isNew, true);
});

test("nested categories roll into their parent, budget included", () => {
  const parent = node("p", { children: [node("c", { baseBudget: 60 })] });
  const row = byId([parent], { p: { "2026-03": 5 }, c: { "2026-03": 70 } }).get("p");
  assert.equal(row?.thisMonth, 75);
  assert.equal(row?.monthlyBudget, 60);
  assert.equal(isOverBudget(row!), true);
});

test("only a budgeted category outside savings can be over budget", () => {
  const spend = { none: { "2026-03": 90 }, saved: { "2026-03": 90 }, exact: { "2026-03": 90 } };
  const rows = byId(
    [node("none"), node("saved", { group: "SAVINGS", baseBudget: 50 }), node("exact", { baseBudget: 90 })],
    spend
  );
  assert.equal(rows.get("none")?.monthlyBudget, undefined);
  for (const row of rows.values()) assert.equal(isOverBudget(row), false);
});

test("a budget used up by last month's overspend still counts as a budget", () => {
  const row = byId([node("a", { baseBudget: 50, budget: -10, carry: -60 })], { a: { "2026-03": 1 } }).get("a");
  assert.equal(row?.monthlyBudget, 0);
  assert.equal(isOverBudget(row!), true);
});
