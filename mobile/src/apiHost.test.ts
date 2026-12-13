import assert from "node:assert/strict";
import test from "node:test";

import { lanHostFromUri } from "./lanHost.ts";

test("the Expo LAN address is taken from the Metro URL", () => {
  assert.equal(lanHostFromUri("exp://172.16.206.48:8083"), "172.16.206.48");
  assert.equal(lanHostFromUri("http://172.16.206.48:8081/index.bundle?platform=ios"), "172.16.206.48");
});

test("localhost is not treated as the phone API host", () => {
  assert.equal(lanHostFromUri("http://127.0.0.1:8081"), undefined);
  assert.equal(lanHostFromUri("localhost:8081"), undefined);
});
