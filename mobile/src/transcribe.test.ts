import assert from "node:assert/strict";
import test from "node:test";

import { mergeSpokenPrompt } from "./spokenPrompt.ts";

test("spoken text fills an empty prompt", () => {
  assert.equal(mergeSpokenPrompt("", "a black smartphone"), "a black smartphone");
});

test("spoken text adds a description after a photo name", () => {
  assert.equal(
    mergeSpokenPrompt("smartphone", "black iPhone from the Apple store"),
    "smartphone. black iPhone from the Apple store",
  );
});
