import assert from "node:assert/strict";
import test from "node:test";

import { identifyErrorMessage, identifyItem, MISSING_API_URL, UNREACHABLE_API } from "./identify.ts";

test("a missing API address uses the set-the-address message", () => {
  assert.equal(identifyErrorMessage(new Error(MISSING_API_URL)), MISSING_API_URL);
});

test("an unreachable API uses a clear connection error", () => {
  assert.equal(identifyErrorMessage(new TypeError("Failed to fetch")), UNREACHABLE_API);
  assert.equal(identifyErrorMessage(new Error("Network request failed")), UNREACHABLE_API);
});

test("identifyItem asks for the API address when it is unset", async () => {
  const previous = process.env.EXPO_PUBLIC_API_URL;
  delete process.env.EXPO_PUBLIC_API_URL;
  try {
    await assert.rejects(() => identifyItem("abc"), { message: MISSING_API_URL });
  } finally {
    if (previous === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = previous;
    }
  }
});

test("identifyItem reports a clear error when the API is unreachable", async () => {
  const previous = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = "http://127.0.0.1:9";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };
  try {
    await assert.rejects(() => identifyItem("abc"), { message: UNREACHABLE_API });
  } finally {
    globalThis.fetch = originalFetch;
    if (previous === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = previous;
    }
  }
});
