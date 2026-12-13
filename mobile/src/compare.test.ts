import assert from "node:assert/strict";
import test from "node:test";

import { availableCards, compareCards, purchaseWindowLeft } from "./compare.ts";

const cards = availableCards();

function labels(rows: { label: string }[]): string[] {
  return rows.map((row) => row.label);
}

test("a $200 television prefers the longer window", () => {
  const result = compareCards("i want to buy a sony tv from xyz store", cards, undefined, 200);
  assert.deepEqual(labels(result.winners), ["Chase Sapphire Preferred"]);
  assert.match(result.because.join(" "), /120 days/);
  assert.match(result.because.join(" "), /Citi Strata Premier/);
});

test("a $2000 television prefers the higher cap", () => {
  const result = compareCards("i want to buy a sony tv", cards, undefined, 2000);
  assert.deepEqual(labels(result.winners), ["Capital One Venture X"]);
  assert.match(result.because.join(" "), /part of a theft/);
  assert.match(result.because.join(" "), /full purchase on the card/);
});

test("an expensive ring ties the cards that cover the full price", () => {
  const result = compareCards("i want to buy a diamond ring", cards, undefined, 8000);
  assert.equal(result.headline, "Even match");
  assert.deepEqual(labels(result.winners), ["American Express Platinum", "Capital One Venture X"]);
});

test("a flight uses trip delay", () => {
  const result = compareCards("i want to buy a flight from delta", cards);
  assert.deepEqual(labels(result.winners), ["Capital One Venture X"]);
  assert.match(result.because.join(" "), /trip-delay/);
});

test("a vague purchase does not pick a card", () => {
  const result = compareCards("i want to buy something nice", cards, undefined, 200);
  assert.deepEqual(result.winners, []);
  assert.equal(result.headline, "Need more detail");
});

test("unrelated text does not rank cards", () => {
  const result = compareCards("i am playing cricket today", cards, undefined, 200);
  assert.deepEqual(result.winners, []);
  assert.equal(result.headline, "Not a purchase");
  assert.deepEqual(result.cards, []);
});

test("a chosen kind overrides words that name a different kind", () => {
  const result = compareCards("i want to buy a sony tv", cards, undefined, 200, "jewelry");
  assert.equal(result.category, "jewelry");
});

test("a recorded buy still inside the Chase window has days left", () => {
  const asOf = new Date("2026-12-13T12:00:00");
  assert.match(
    purchaseWindowLeft("Chase", "Sapphire Preferred", "2026-12-01", asOf) ?? "",
    /days of purchase protection left/,
  );
});

test("a recorded buy past the window is closed", () => {
  const asOf = new Date("2026-12-13T12:00:00");
  assert.equal(
    purchaseWindowLeft("Chase", "Sapphire Preferred", "2026-01-01", asOf),
    "Purchase protection has ended",
  );
});
