import assert from "node:assert/strict";
import { test } from "node:test";
import { netSpending, type SpendingInput } from "./spending";

let nextId = 0;
function txn(amount: number, date: string, overrides: Partial<SpendingInput> = {}): SpendingInput {
  return {
    id: `t${nextId++}`,
    name: "Shop",
    merchantName: null,
    amount,
    date: new Date(`${date}T00:00:00Z`),
    categoryId: null,
    plaidCategoryPrimary: "GENERAL_MERCHANDISE",
    plaidCategoryDetail: "GENERAL_MERCHANDISE_ELECTRONICS",
    offsetsAsExpense: [],
    offsetsAsCredit: [],
    ...overrides,
  };
}
const cardPayment = () =>
  txn(500, "2026-12-11", {
    plaidCategoryPrimary: "LOAN_PAYMENTS",
    plaidCategoryDetail: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT",
  });
const total = (rows: { amount: number }[]) =>
  Math.round(rows.reduce((sum, r) => sum + r.amount, 0) * 100) / 100;

test("a card payment isn't counted on top of the card's purchases", () => {
  assert.equal(total(netSpending([txn(80, "2026-12-05"), cardPayment()], true)), 80);
});

test("a card payment counts when no card is in the budget", () => {
  assert.equal(total(netSpending([cardPayment()], false)), 500);
});

test("a linked $40 refund makes a $100 purchase count as $60", () => {
  const purchase = txn(100, "2026-11-20", { offsetsAsExpense: [{ amount: 40 }] });
  const refund = txn(-40, "2026-12-10", { offsetsAsCredit: [{ amount: 40 }] });
  const rows = netSpending([refund, purchase], true);
  assert.deepEqual(
    rows.map((r) => [r.date, r.amount]),
    [["2026-11-20", 60]]
  );
});

test("an unlinked refund comes off its category in the month it arrives", () => {
  const rows = netSpending([txn(-30, "2026-12-15"), txn(120, "2026-12-03")], true);
  assert.equal(total(rows), 90);
});

test("a refund never takes a category below zero", () => {
  assert.equal(total(netSpending([txn(-80, "2026-12-15"), txn(30, "2026-12-03")], true)), 0);
});

test("a refund doesn't reduce a different category", () => {
  const travel = { plaidCategoryPrimary: "TRAVEL", plaidCategoryDetail: "TRAVEL_FLIGHTS" };
  assert.equal(
    total(netSpending([txn(-80, "2026-12-15", travel), txn(30, "2026-12-03")], true)),
    30
  );
});

test("income and incoming transfers aren't refunds or spending", () => {
  const pay = txn(-1900, "2026-12-15", {
    plaidCategoryPrimary: "INCOME",
    plaidCategoryDetail: "INCOME_WAGES",
  });
  const transfer = txn(-200, "2026-12-15", {
    plaidCategoryPrimary: "TRANSFER_IN",
    plaidCategoryDetail: "TRANSFER_IN_ACCOUNT_TRANSFER",
  });
  assert.deepEqual(netSpending([pay, transfer], true), []);
});

test("repayments can't push a purchase below zero", () => {
  assert.equal(total(netSpending([txn(20, "2026-12-03", { offsetsAsExpense: [{ amount: 50 }] })], true)), 0);
});

const rules = {
  byMerchant: { shop: "groceries" },
  primaries: { groceries: "FOOD_AND_DRINK", gifts: null, transfers: "TRANSFER_OUT" },
};

test("a remembered store files every one of its transactions", () => {
  const rows = netSpending([txn(20, "2026-12-05"), txn(30, "2025-03-01")], true, rules);
  assert.deepEqual(
    rows.map((r) => [r.categoryId, r.primary]),
    [
      ["groceries", "FOOD_AND_DRINK"],
      ["groceries", "FOOD_AND_DRINK"],
    ]
  );
});

test("a choice for one transaction beats its store's", () => {
  const [row] = netSpending([txn(20, "2026-12-05", { categoryId: "gifts" })], true, rules);
  assert.deepEqual([row.categoryId, row.primary], ["gifts", null]);
});

test("a refund comes off the category its store was filed under", () => {
  const refund = txn(-30, "2026-12-15", { plaidCategoryDetail: "GENERAL_MERCHANDISE_OTHER" });
  assert.equal(total(netSpending([refund, txn(120, "2026-12-03")], true, rules)), 90);
});
