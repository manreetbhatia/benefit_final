import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test, { beforeEach } from "node:test";

import { appStorage, keychain } from "./testing/stubs.ts";

const STUBBED = ["react-native", "expo-crypto", "expo-secure-store", "@react-native-async-storage/async-storage"];
const stubs = new URL("./testing/stubs.ts", import.meta.url).href;

registerHooks({
  resolve(specifier, context, next) {
    if (STUBBED.includes(specifier)) {
      return { url: stubs, shortCircuit: true };
    }
    const bare = specifier.startsWith(".") && !specifier.includes(".", 2);
    return next(bare ? `${specifier}.ts` : specifier, context);
  },
});

const { AccountError, addPurchase, currentAccount, listPurchases, login, logout, saveCards, signup } =
  await import("./accounts.ts");

const asha = { username: "Asha_1", password: "secret1", name: "Asha  Rao", cards: ["Chase::Sapphire Preferred"] };

beforeEach(() => {
  keychain.clear();
  appStorage.clear();
});

test("signup signs the person in and tidies the name and username", async () => {
  const account = await signup(asha);
  assert.deepEqual(account, { username: "asha_1", name: "Asha Rao", cards: ["Chase::Sapphire Preferred"] });
  assert.deepEqual(await currentAccount(), account);
});

test("the password is not stored, and the hash is salted per account", async () => {
  await signup(asha);
  await signup({ ...asha, username: "asha_2" });
  const saved = [...keychain.values()];
  assert.equal(saved.length, 2);
  assert.ok(saved.every((value) => !value.includes("secret1")));
  const [first, second] = saved.map((value) => JSON.parse(value));
  assert.match(first.passwordHash, /^[0-9a-f]{64}$/);
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.passwordHash, second.passwordHash);
  assert.ok([...appStorage.values()].every((value) => !value.includes(first.passwordHash)));
});

test("login needs the right password", async () => {
  await signup(asha);
  await logout();
  assert.equal(await currentAccount(), null);
  assert.equal(await login("asha_1", "secret2"), null);
  assert.equal(await login("asha_1", ""), null);
  assert.equal(await currentAccount(), null);
  const account = await login("  ASHA_1 ", "secret1");
  assert.equal(account?.name, "Asha Rao");
  assert.deepEqual(await currentAccount(), account);
});

test("login with an unknown or malformed username fails quietly", async () => {
  await signup(asha);
  assert.equal(await login("nobody", "secret1"), null);
  assert.equal(await login("asha/../1", "secret1"), null);
  assert.equal(await login("", "secret1"), null);
});

test("a taken username and a bad form are refused with a readable message", async () => {
  await signup(asha);
  await assert.rejects(signup({ ...asha, password: "another1" }), (error) => {
    assert.ok(error instanceof AccountError);
    assert.equal(error.message, "That username is already taken.");
    return true;
  });
  await assert.rejects(signup({ ...asha, username: "new_one", cards: [] }), /Select at least one card/);
  assert.equal((await login("asha_1", "secret1"))?.username, "asha_1");
  assert.equal(await login("asha_1", "another1"), null);
});

test("card changes are saved on the account and survive a new login", async () => {
  await signup(asha);
  saveCards("asha_1", []);
  saveCards("asha_1", ["Citi::Strata Premier"]);
  await saveCards("asha_1", ["Citi::Strata Premier", "Chase::Sapphire Preferred"]);
  await logout();
  const account = await login("asha_1", "secret1");
  assert.deepEqual(account?.cards, ["Citi::Strata Premier", "Chase::Sapphire Preferred"]);
});

const tv = {
  item: "  Sony   TV ",
  merchant: "xyz store",
  amount: "$200",
  date: "2026-03-02",
  issuer: "Chase",
  cardName: "Sapphire Preferred",
};

test("a purchase is saved on the account, newest date first", async () => {
  await signup(asha);
  const older = await addPurchase("asha_1", { ...tv, item: "Lamp", date: "2026-01-01" });
  const newer = await addPurchase("asha_1", tv);
  const purchases = await listPurchases("asha_1");
  assert.deepEqual(
    purchases.map((purchase) => purchase.item),
    ["Sony TV", "Lamp"],
  );
  assert.equal(purchases[0].id, newer.id);
  assert.equal(purchases[1].id, older.id);
  assert.equal(purchases[0].amount, 200);
  assert.equal(purchases[0].merchant, "xyz store");
  assert.match(purchases[0].id, /^own_[0-9a-f]{8}$/);
});

test("two purchases on the same day keep the later one first", async () => {
  await signup(asha);
  const first = addPurchase("asha_1", { ...tv, item: "First" });
  const second = addPurchase("asha_1", { ...tv, item: "Second" });
  await first;
  await second;
  assert.deepEqual(
    (await listPurchases("asha_1")).map((purchase) => purchase.item),
    ["Second", "First"],
  );
});

test("a purchase survives logging out and a card change", async () => {
  await signup(asha);
  await addPurchase("asha_1", tv);
  await saveCards("asha_1", ["Chase::Sapphire Preferred", "Citi::Strata Premier"]);
  await logout();
  await login("asha_1", "secret1");
  assert.equal((await listPurchases("asha_1"))[0].item, "Sony TV");
  assert.ok([...keychain.values()].every((value) => !value.includes("Sony TV")));
});

test("another account cannot see the purchase", async () => {
  await signup(asha);
  await addPurchase("asha_1", tv);
  await signup({ ...asha, username: "ravi", cards: ["Citi::Strata Premier"] });
  assert.deepEqual(await listPurchases("ravi"), []);
  assert.equal((await listPurchases("asha_1")).length, 1);
});

test("a purchase is refused when the form or the card is wrong", async () => {
  await signup(asha);
  await assert.rejects(addPurchase("asha_1", { ...tv, item: " " }), /what was bought/);
  await assert.rejects(addPurchase("asha_1", { ...tv, amount: "0" }), /greater than zero/);
  await assert.rejects(addPurchase("asha_1", { ...tv, date: "2026-02-29" }), /YYYY-MM-DD/);
  await assert.rejects(addPurchase("asha_1", { ...tv, issuer: "Citi", cardName: "Strata Premier" }), /not on this account/);
  await assert.rejects(addPurchase("nobody", tv), /Account not found/);
  assert.deepEqual(await listPurchases("asha_1"), []);
});

test("a broken purchase list is treated as empty", async () => {
  appStorage.set("benefitscope.purchases.asha_1", "{");
  assert.deepEqual(await listPurchases("asha_1"), []);
  appStorage.set("benefitscope.purchases.asha_1", JSON.stringify([{ id: 4 }, { item: "nope" }]));
  assert.deepEqual(await listPurchases("asha_1"), []);
});

test("accounts do not see each other's cards", async () => {
  await signup(asha);
  await signup({ ...asha, username: "ravi", cards: ["Citi::Strata Premier"] });
  assert.deepEqual((await currentAccount())?.cards, ["Citi::Strata Premier"]);
  assert.deepEqual((await login("asha_1", "secret1"))?.cards, ["Chase::Sapphire Preferred"]);
});
