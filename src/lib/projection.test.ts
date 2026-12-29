import assert from "node:assert/strict";
import { test } from "node:test";
import {
  billsDue,
  everydayPerDay,
  freeToSpend,
  monthOutcome,
  projectMonth,
  runningTotal,
  type ProjectionMonth,
  type UpcomingItem,
} from "./projection";
import type { RecurringCharge } from "./recurring";

const charge = (over: Partial<RecurringCharge>): RecurringCharge => ({
  key: "c",
  store: "c",
  name: "Bill",
  kind: "bill",
  cadence: "monthly",
  amount: 50,
  varies: false,
  monthlyAmount: 50,
  lastDate: "2026-11-20",
  nextDate: "2026-12-20",
  ended: false,
  priceChange: null,
  latestId: "x",
  transactionIds: [],
  count: 5,
  ...over,
});
const item = (date: string, amount: number, over: Partial<UpcomingItem> = {}): UpcomingItem => ({
  id: date,
  date,
  name: "Item",
  amount,
  source: "bill",
  categoryId: null,
  group: "NEEDS",
  ...over,
});
const month: ProjectionMonth = {
  month: "2026-12",
  actual: runningTotal(
    [{ date: "2026-12-01", amount: 100 }, { date: "2026-12-10", amount: 50 }, { date: "2026-11-30", amount: 999 }],
    "2026-12",
    "2026-12-10"
  ),
  upcoming: [
    item("2026-12-15", 200),
    item("2026-12-20", 300, { source: "planned", group: "WANTS" }),
    item("2026-12-28", 400, { group: "SAVINGS" }),
  ],
  budget: 2000,
  flexible: { spent: 150, budget: 1000 },
};
const dates = (c: RecurringCharge, m: string, today: string) => billsDue([c], m, today).map((b) => b.date);

test("the running total covers the 1st to today", () => {
  assert.equal(month.actual.length, 10);
  assert.deepEqual([month.actual[0], month.actual[8], month.actual[9]], [100, 100, 150]);
});

test("a monthly bill is due once in each month", () => {
  assert.deepEqual(dates(charge({}), "2026-12", "2026-12-10"), ["2026-12-20"]);
  assert.deepEqual(dates(charge({}), "2027-01", "2026-12-10"), ["2027-01-20"]);
});

test("a weekly charge is due several times", () => {
  const weekly = charge({ cadence: "weekly", nextDate: "2026-12-12" });
  assert.deepEqual(dates(weekly, "2026-12", "2026-12-10"), ["2026-12-12", "2026-12-19", "2026-12-26"]);
});

test("a late bill is expected today, and only in the current month", () => {
  const late = charge({ nextDate: "2026-12-07" });
  assert.deepEqual(dates(late, "2026-12", "2026-12-10"), ["2026-12-10"]);
  assert.deepEqual(dates(late, "2027-01", "2026-12-10"), ["2027-01-07"]);
});

test("a bill on the 31st stays at the month end", () => {
  const end = charge({ nextDate: "2026-12-31" });
  assert.deepEqual(dates(end, "2027-01", "2026-12-10"), ["2027-01-31"]);
});

test("bills and everyday spending carry the line on from today", () => {
  const points = projectMonth(month, 10);
  assert.deepEqual(points[9], { day: 10, actual: 150, expected: 150, withPlans: 150 });
  assert.deepEqual(points[14], { day: 15, expected: 400, withPlans: 400 });
  // 21 days at $10, $600 of bills, and $300 of plans on the second line only
  assert.deepEqual(points[30], { day: 31, expected: 960, withPlans: 1260 });
  assert.equal(monthOutcome(month, 10), 1260);
});

test("an item due today still counts", () => {
  const today = { ...month, upcoming: [item("2026-12-10", 70)] };
  assert.equal(projectMonth(today, 0)[30].expected, 220);
});

test("a month that hasn't begun starts from nothing", () => {
  const next = { ...month, month: "2027-01", actual: [], upcoming: [item("2027-01-05", 80)] };
  const points = projectMonth(next, 10);
  assert.deepEqual([points[0], points[4]], [{ day: 1, expected: 10 }, { day: 5, expected: 130 }]);
});

test("free to spend keeps the savings target out of it", () => {
  assert.equal(freeToSpend(month), 350);
});

test("everyday spending leaves out the bills", () => {
  const entries = [
    { id: "a", date: "2026-12-01", amount: 60, isRefund: false, merchantKey: "shop" },
    { id: "rent", date: "2026-12-05", amount: 900, isRefund: false, merchantKey: "landlord" },
    { id: "back", date: "2026-12-06", amount: -90, isRefund: true, merchantKey: "landlord" },
    { id: "b", date: "2026-12-10", amount: 40, isRefund: false, merchantKey: "shop" },
  ];
  const rent = [charge({ store: "landlord", transactionIds: ["rent"] })];
  assert.equal(everydayPerDay(entries, rent, "2026-12-10"), 10);
  assert.equal(everydayPerDay([], [], "2026-12-10"), 0);
});
