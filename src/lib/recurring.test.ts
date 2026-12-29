import assert from "node:assert/strict";
import { test } from "node:test";
import { findRecurring, monthlyTotal, type RecurringInput } from "./recurring";

let nextId = 0;
const charges = (
  store: string,
  detail: string,
  rows: [date: string, gross: number][]
): RecurringInput[] =>
  rows.map(([date, gross]) => ({
    id: `t${nextId++}`,
    merchantKey: store.toLowerCase(),
    name: store,
    date,
    gross,
    detail,
  }));
const TV = "ENTERTAINMENT_TV_AND_MOVIES";
const POWER = "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY";
const TODAY = "2026-12-20";

test("a monthly subscription is found with its next date", () => {
  const [c] = findRecurring(
    charges("Netflix", TV, [["2026-09-15", 16], ["2026-10-15", 16], ["2026-11-16", 16], ["2026-12-15", 16]]),
    TODAY
  );
  assert.deepEqual(
    [c.cadence, c.kind, c.amount, c.nextDate, c.ended, c.varies],
    ["monthly", "subscription", 16, "2027-01-15", false, false]
  );
});

test("a price increase is reported and used for the next charge", () => {
  const [c] = findRecurring(
    charges("Netflix", TV, [["2026-08-15", 16], ["2026-09-15", 16], ["2026-10-15", 16], ["2026-11-15", 18], ["2026-12-15", 18]]),
    TODAY
  );
  assert.deepEqual(c.priceChange, { from: 16, to: 18, date: "2026-11-15" });
  assert.equal(c.amount, 18);
});

test("a bill that changes every month is an estimate", () => {
  const [c] = findRecurring(
    charges("Hydro", POWER, [["2026-09-10", 80], ["2026-10-11", 95], ["2026-11-10", 110], ["2026-12-10", 100]]),
    TODAY
  );
  assert.deepEqual([c.kind, c.varies, c.amount], ["bill", true, 97.5]);
});

test("a regular habit isn't a bill", () => {
  const rows = charges("Metro", "FOOD_AND_DRINK_GROCERIES", [
    ["2026-11-14", 82], ["2026-11-21", 61], ["2026-11-28", 95], ["2026-12-05", 70], ["2026-12-12", 88], ["2026-12-19", 64],
  ]);
  assert.deepEqual(findRecurring(rows, TODAY), []);
});

test("a meal at the same price every month isn't a bill", () => {
  const rows = charges("KFC", "FOOD_AND_DRINK_FAST_FOOD", [["2026-10-19", 12], ["2026-11-19", 12], ["2026-12-19", 12]]);
  assert.deepEqual(findRecurring(rows, TODAY), []);
});

test("regular shopping with a different total each time isn't a bill", () => {
  const rows = charges("Indigo", "GENERAL_MERCHANDISE_BOOKSTORES_AND_NEWSSTANDS", [
    ["2026-09-14", 20], ["2026-10-14", 46], ["2026-11-14", 31], ["2026-12-14", 38],
  ]);
  assert.deepEqual(findRecurring(rows, TODAY), []);
});

test("irregular visits at the same price aren't a bill", () => {
  const rows = charges("Cinema", "ENTERTAINMENT_TV_AND_MOVIES", [
    ["2026-10-02", 4], ["2026-10-05", 4], ["2026-10-29", 4], ["2026-11-01", 4], ["2026-12-11", 4],
  ]);
  assert.deepEqual(findRecurring(rows, TODAY), []);
});

test("one company billing two things gives two charges", () => {
  const rows = charges("Apple", TV, [
    ["2026-09-03", 11], ["2026-09-20", 3], ["2026-10-03", 11], ["2026-10-20", 3],
    ["2026-11-03", 11], ["2026-11-20", 3], ["2026-12-03", 11],
  ]);
  assert.deepEqual(
    findRecurring(rows, TODAY).map((c) => [c.key, c.nextDate]),
    [["apple|3.00", "2026-12-20"], ["apple|11.00", "2027-01-03"]]
  );
});

test("a subscription that stopped charging has ended", () => {
  const [c] = findRecurring(
    charges("Gym", "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS", [["2026-07-01", 45], ["2026-08-01", 45], ["2026-09-01", 45]]),
    TODAY
  );
  assert.equal(c.ended, true);
});

test("a due day near the month end stays on course", () => {
  const next = (rows: [string, number][]) => findRecurring(charges("Rent", "RENT_AND_UTILITIES_RENT", rows), TODAY)[0].nextDate;
  assert.equal(next([["2026-08-31", 900], ["2026-09-30", 900], ["2026-10-31", 900], ["2026-11-30", 900]]), "2026-12-31");
  // Usually the 1st, but the last one landed a day early
  assert.equal(next([["2026-09-01", 900], ["2026-10-01", 900], ["2026-11-01", 900], ["2026-11-30", 900]]), "2027-01-01");
});

test("cadences are spread over a month before they're added up", () => {
  const yearly = charges("Domain", "GENERAL_SERVICES_OTHER_GENERAL_SERVICES", [["2025-03-01", 120], ["2026-03-01", 120]]);
  const monthly = charges("Netflix", TV, [["2026-10-15", 16], ["2026-11-15", 16], ["2026-12-15", 16]]);
  assert.equal(monthlyTotal(findRecurring([...yearly, ...monthly], TODAY)), 26);
});
