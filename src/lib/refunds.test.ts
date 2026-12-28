import assert from "node:assert/strict";
import { test } from "node:test";
import { matchRefunds, unusedCredit, type Matchable } from "./refunds";

const row = (id: string, amount: number, date: string, over: Partial<Matchable> = {}): Matchable => ({
  id,
  amount,
  date,
  accountId: "card",
  merchant: "Best Buy",
  ...over,
});
const pairs = (refunds: Matchable[], purchases: Matchable[]) =>
  matchRefunds(refunds, purchases).map((m) => [m.refundId, m.purchaseId, m.amount]);

test("an equal amount from the same merchant is matched, ignoring case and punctuation", () => {
  assert.deepEqual(
    pairs([row("r", 80, "2026-12-20", { merchant: "BEST-BUY" })], [row("p", 80, "2026-12-05")]),
    [["r", "p", 80]]
  );
});

test("the most recent equal purchase wins", () => {
  assert.deepEqual(
    pairs([row("r", 80, "2026-12-20")], [row("old", 80, "2026-11-05"), row("new", 80, "2026-12-05")]),
    [["r", "new", 80]]
  );
});

test("two equal refunds go to two purchases", () => {
  const result = pairs(
    [row("r1", 80, "2026-12-20"), row("r2", 80, "2026-12-21")],
    [row("p1", 80, "2026-12-01"), row("p2", 80, "2026-12-02")]
  );
  assert.deepEqual(new Set(result.map((r) => r[1])), new Set(["p1", "p2"]));
});

test("a partial refund is matched only when one purchase fits", () => {
  const refund = [row("r", 30, "2026-12-20")];
  assert.deepEqual(pairs(refund, [row("p", 100, "2026-12-05")]), [["r", "p", 30]]);
  assert.deepEqual(pairs(refund, [row("p", 100, "2026-12-05"), row("q", 50, "2026-12-06")]), []);
});

test("other accounts, other merchants, later and very old purchases don't match", () => {
  const refund = [row("r", 80, "2026-12-20")];
  assert.deepEqual(pairs(refund, [row("p", 80, "2026-12-05", { accountId: "chequing" })]), []);
  assert.deepEqual(pairs(refund, [row("p", 80, "2026-12-05", { merchant: "Apple" })]), []);
  assert.deepEqual(pairs(refund, [row("p", 80, "2026-12-21")]), []);
  assert.deepEqual(pairs(refund, [row("p", 80, "2026-05-01")]), []);
});

test("unusedCredit is what's left of a deposit after its links", () => {
  assert.equal(unusedCredit({ amount: -50, offsetsAsCredit: [{ amount: 20.1 }] }), 29.9);
  assert.equal(unusedCredit({ amount: -50, offsetsAsCredit: [{ amount: 50 }] }), 0);
});
