import assert from "node:assert/strict";
import test from "node:test";

import { cleanPurchase, parseAmount, parseDate, purchaseProblem, type PurchaseDraft } from "./purchaseRules.ts";

const good: PurchaseDraft = {
  item: "  Sony   TV ",
  merchant: " xyz   store ",
  amount: "$1,200.50",
  date: "2026-03-02",
  card: "Chase::Sapphire Preferred",
};

test("a complete purchase is tidied", () => {
  assert.equal(purchaseProblem(good), null);
  assert.deepEqual(cleanPurchase(good), {
    item: "Sony TV",
    merchant: "xyz store",
    amount: 1200.5,
    date: "2026-03-02",
  });
});

test("amounts accept dollars and cents and reject anything else", () => {
  assert.equal(parseAmount("200"), 200);
  assert.equal(parseAmount(" 1,200.5 "), 1200.5);
  assert.equal(parseAmount("0"), 0);
  assert.equal(parseAmount("-3"), -3);
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount("200 dollars"), null);
  assert.equal(parseAmount("12.3.4"), null);
});

test("dates must be real days written YYYY-MM-DD", () => {
  assert.equal(parseDate("2024-02-29"), "2024-02-29");
  assert.equal(parseDate("2026-02-29"), null);
  assert.equal(parseDate("2026-13-01"), null);
  assert.equal(parseDate("2026-4-2"), null);
  assert.equal(parseDate("1899-01-01"), null);
  assert.equal(parseDate(""), null);
});

test("problems are reported in order", () => {
  assert.equal(purchaseProblem({ ...good, item: "  " }), "Enter what was bought and which store.");
  assert.equal(purchaseProblem({ ...good, merchant: "" }), "Enter what was bought and which store.");
  assert.equal(purchaseProblem({ ...good, amount: "free" }), "Enter the amount as a number.");
  assert.equal(purchaseProblem({ ...good, amount: "0" }), "Amount must be greater than zero.");
  assert.equal(purchaseProblem({ ...good, date: "March 2" }), "Enter the date as YYYY-MM-DD.");
  assert.equal(purchaseProblem({ ...good, card: "" }), "Choose the card you used.");
  assert.equal(cleanPurchase({ ...good, amount: "0" }), null);
});
