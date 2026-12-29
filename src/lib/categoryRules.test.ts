import assert from "node:assert/strict";
import { test } from "node:test";
import { chosenCategory, merchantKeyFor } from "./categoryRules";

const txn = (name: string, merchantName: string | null = null, categoryId: string | null = null) => ({
  name,
  merchantName,
  categoryId,
});

test("a store keeps one key however its name is written", () => {
  assert.equal(merchantKeyFor(txn("x", "Tim Hortons")), merchantKeyFor(txn("y", "TIM HORTONS")));
});

test("changing reference numbers don't make a new store", () => {
  assert.equal(
    merchantKeyFor(txn("CORNER CAFE #0421 REF99812")),
    merchantKeyFor(txn("CORNER CAFE #0007 REF10344"))
  );
});

test("a name made only of numbers still has a key", () => {
  assert.equal(merchantKeyFor(txn("#8841")), "8841");
});

test("a transaction's own category wins, then its store's, then Plaid's", () => {
  const rules = { uber: "transport" };
  assert.deepEqual(chosenCategory(txn("a", "Uber", "work"), rules), { id: "work", from: "transaction" });
  assert.deepEqual(chosenCategory(txn("a", "Uber"), rules), { id: "transport", from: "store" });
  assert.equal(chosenCategory(txn("a", "Lyft"), rules), null);
  assert.equal(chosenCategory(txn("a", "Constructor"), rules), null);
});
