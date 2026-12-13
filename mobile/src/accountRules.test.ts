import assert from "node:assert/strict";
import test from "node:test";

import { cleanName, cleanUsername, isUsername, signupProblem } from "./accountRules.ts";

const good = { username: "Asha_1", password: "secret1", name: "Asha  Rao", cards: ["Chase::Sapphire Preferred"] };

test("a complete signup has no problem", () => {
  assert.equal(signupProblem(good), null);
});

test("usernames are trimmed and lowercased", () => {
  assert.equal(cleanUsername("  Asha_1 "), "asha_1");
});

test("names collapse extra spaces", () => {
  assert.equal(cleanName("  Asha   Rao "), "Asha Rao");
});

test("short, symbol, and underscore-only usernames are refused", () => {
  for (const username of ["ab", "a b c", "asha!", "___", "asha.rao"]) {
    assert.equal(signupProblem({ ...good, username }), "Username must be at least 3 letters or numbers.");
  }
});

test("a very long username is refused", () => {
  assert.equal(signupProblem({ ...good, username: "a".repeat(33) }), "Username must be 32 characters or fewer.");
});

test("problems are reported in the desktop order", () => {
  assert.equal(signupProblem({ ...good, password: "12345" }), "Password must be at least 6 characters.");
  assert.equal(signupProblem({ ...good, name: "   " }), "Enter the name to show on the account.");
  assert.equal(signupProblem({ ...good, cards: [] }), "Select at least one card.");
  assert.equal(
    signupProblem({ username: "ab", password: "", name: "", cards: [] }),
    "Username must be at least 3 letters or numbers.",
  );
});

test("only storage-safe usernames are looked up", () => {
  assert.equal(isUsername("asha_1"), true);
  assert.equal(isUsername("asha/1"), false);
  assert.equal(isUsername(""), false);
});
