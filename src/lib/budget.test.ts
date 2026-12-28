import assert from "node:assert/strict";
import { test } from "node:test";
import { groupTotals, type CategoryNode } from "./categories";
import { calculateNetWorth } from "./networth";
import { carryInto, rolloverSeries, type RolloverSettings } from "./rollover";

const settings = (over: Partial<RolloverSettings> = {}): RolloverSettings => ({
  enabled: true,
  cap: null,
  resetMonths: null,
  resetFrom: null,
  ...over,
});
const months = ["2026-01", "2026-02", "2026-03"];

test("rollover carries a surplus and an overspend forward", () => {
  assert.equal(carryInto(months, "2026-02", 100, { "2026-01": 70 }, settings()), 30);
  assert.equal(carryInto(months, "2026-02", 100, { "2026-01": 130 }, settings()), -30);
  assert.equal(carryInto(months, "2026-03", 100, { "2026-01": 70, "2026-02": 110 }, settings()), 20);
});

test("rollover does nothing when it's off", () => {
  assert.equal(carryInto(months, "2026-03", 100, { "2026-01": 70 }, settings({ enabled: false })), 0);
});

test("rollover respects its cap in both directions", () => {
  assert.equal(carryInto(months, "2026-02", 100, { "2026-01": 10 }, settings({ cap: 25 })), 25);
  assert.equal(carryInto(months, "2026-02", 100, { "2026-01": 190 }, settings({ cap: 25 })), -25);
});

test("an untouched balance expires after the chosen idle months", () => {
  const points = rolloverSeries(months, 100, {}, settings({ resetMonths: 2 }));
  assert.deepEqual(points.map((p) => p.carryOut), [100, 0, 100]);
});

test("months before a manual reset carry nothing", () => {
  assert.equal(carryInto(months, "2026-03", 100, { "2026-02": 60 }, settings({ resetFrom: "2026-02" })), 40);
});

test("a group's totals include nested categories, whose budgets replace the parent's", () => {
  const node = (over: Partial<CategoryNode>): CategoryNode => ({
    id: "x",
    name: "x",
    group: "WANTS",
    budget: 0,
    baseBudget: 0,
    carry: 0,
    rollover: settings({ enabled: false }),
    spent: 0,
    children: [],
    ...over,
  });
  const nodes = [
    node({
      budget: 999,
      spent: 5,
      children: [node({ budget: 60, spent: 20 }), node({ budget: 40, spent: 10 })],
    }),
    node({ group: "NEEDS", budget: 500, spent: 400 }),
  ];
  assert.deepEqual(groupTotals(nodes, "WANTS"), { budget: 100, spent: 35 });
});

test("net worth subtracts cards and loans", () => {
  const account = (type: string, currentBalance: number) =>
    ({ type, currentBalance }) as unknown as Parameters<typeof calculateNetWorth>[0][number];
  assert.equal(
    calculateNetWorth([account("depository", 1000), account("credit", 300), account("loan", 200)]),
    500
  );
});
