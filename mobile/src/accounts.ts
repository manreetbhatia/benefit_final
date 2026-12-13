import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { cleanName, cleanUsername, isUsername, signupProblem, type SignupInput } from "./accountRules";
import { cleanPurchase, purchaseProblem } from "./purchaseRules";

export type Account = {
  username: string;
  name: string;
  cards: string[];
};

export type Purchase = {
  id: string;
  issuer: string;
  cardName: string;
  item: string;
  merchant: string;
  amount: number;
  date: string;
};

export type PurchaseInput = {
  item: string;
  merchant: string;
  amount: string;
  date: string;
  issuer: string;
  cardName: string;
};

type StoredAccount = Account & {
  salt: string;
  passwordHash: string;
};

/** An error whose message is written for the person signing up. */
export class AccountError extends Error {}

const SESSION_KEY = "benefitscope.session";

// Purchases stay out of the keychain. A long list would pass the size limit
// there, and they are not credentials.
function purchasesKey(username: string): string {
  return `benefitscope.purchases.${username}`;
}

// Each record holds a password hash, so on a phone it goes in the keychain.
// The browser preview has no keychain and falls back to browser storage.
const records =
  Platform.OS === "web"
    ? {
        read: (key: string) => AsyncStorage.getItem(key),
        write: (key: string, value: string) => AsyncStorage.setItem(key, value),
      }
    : {
        read: (key: string) => SecureStore.getItemAsync(key),
        write: (key: string, value: string) => SecureStore.setItemAsync(key, value),
      };

function recordKey(username: string): string {
  return `benefitscope.account.${username}`;
}

function publicAccount(record: StoredAccount): Account {
  return { username: record.username, name: record.name, cards: [...record.cards] };
}

function newSalt(): string {
  return Array.from(Crypto.getRandomBytes(16), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hashPassword(password: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${password}`);
}

async function readRecord(username: string): Promise<StoredAccount | null> {
  if (!isUsername(username)) {
    return null;
  }
  const saved = await records.read(recordKey(username));
  if (!saved) {
    return null;
  }
  try {
    const record = JSON.parse(saved) as StoredAccount;
    return record && record.username === username && Array.isArray(record.cards) ? record : null;
  } catch {
    return null;
  }
}

export async function signup(input: SignupInput): Promise<Account> {
  const problem = signupProblem(input);
  if (problem) {
    throw new AccountError(problem);
  }
  const username = cleanUsername(input.username);
  if (await readRecord(username)) {
    throw new AccountError("That username is already taken.");
  }
  const salt = newSalt();
  const record: StoredAccount = {
    username,
    name: cleanName(input.name),
    cards: [...input.cards],
    salt,
    passwordHash: await hashPassword(input.password, salt),
  };
  await records.write(recordKey(username), JSON.stringify(record));
  await AsyncStorage.setItem(SESSION_KEY, username);
  return publicAccount(record);
}

export async function login(username: string, password: string): Promise<Account | null> {
  const record = await readRecord(cleanUsername(username));
  if (!record || (await hashPassword(password, record.salt)) !== record.passwordHash) {
    return null;
  }
  await AsyncStorage.setItem(SESSION_KEY, record.username);
  return publicAccount(record);
}

/** The account left signed in on this phone, if any. */
export async function currentAccount(): Promise<Account | null> {
  const username = await AsyncStorage.getItem(SESSION_KEY);
  const record = username ? await readRecord(username) : null;
  return record ? publicAccount(record) : null;
}

export async function logout(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}

function isPurchase(value: unknown): value is Purchase {
  if (!value || typeof value !== "object") {
    return false;
  }
  const row = value as Purchase;
  return (
    typeof row.id === "string" &&
    row.id.length > 0 &&
    typeof row.issuer === "string" &&
    typeof row.cardName === "string" &&
    typeof row.item === "string" &&
    typeof row.merchant === "string" &&
    typeof row.amount === "number" &&
    Number.isFinite(row.amount) &&
    typeof row.date === "string"
  );
}

function byNewest(left: Purchase, right: Purchase): number {
  return right.date < left.date ? -1 : right.date > left.date ? 1 : 0;
}

async function readPurchases(username: string): Promise<Purchase[]> {
  if (!isUsername(username)) {
    return [];
  }
  const saved = await AsyncStorage.getItem(purchasesKey(username));
  if (!saved) {
    return [];
  }
  try {
    const parsed = JSON.parse(saved) as unknown;
    return Array.isArray(parsed) ? parsed.filter(isPurchase).sort(byNewest) : [];
  } catch {
    return [];
  }
}

export function listPurchases(username: string): Promise<Purchase[]> {
  return readPurchases(cleanUsername(username));
}

const purchaseWrites = new Map<string, Promise<void>>();

/** Writes for one account run one after another, so two saves cannot drop a row. */
export function addPurchase(username: string, input: PurchaseInput): Promise<Purchase> {
  const name = cleanUsername(username);
  const run = (purchaseWrites.get(name) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => commitPurchase(name, input));
  purchaseWrites.set(
    name,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

async function commitPurchase(username: string, input: PurchaseInput): Promise<Purchase> {
  const card = input.issuer && input.cardName ? `${input.issuer}::${input.cardName}` : "";
  const draft = { item: input.item, merchant: input.merchant, amount: input.amount, date: input.date, card };
  const problem = purchaseProblem(draft);
  if (problem) {
    throw new AccountError(problem);
  }
  const clean = cleanPurchase(draft);
  if (!clean) {
    throw new AccountError("Enter what was bought and which store.");
  }
  const record = await readRecord(username);
  if (!record) {
    throw new AccountError("Account not found.");
  }
  if (!record.cards.includes(card)) {
    throw new AccountError("That card is not on this account.");
  }
  const purchase: Purchase = {
    id: `own_${newSalt().slice(0, 8)}`,
    issuer: input.issuer,
    cardName: input.cardName,
    item: clean.item,
    merchant: clean.merchant,
    amount: clean.amount,
    date: clean.date,
  };
  const purchases = [purchase, ...(await readPurchases(username))].sort(byNewest);
  await AsyncStorage.setItem(purchasesKey(username), JSON.stringify(purchases));
  return purchase;
}

let lastSave: Promise<void> = Promise.resolve();

/** Saves run one after another, so quick taps cannot land out of order. */
export function saveCards(username: string, cards: string[]): Promise<void> {
  lastSave = lastSave
    .catch(() => undefined)
    .then(async () => {
      const record = await readRecord(username);
      if (record) {
        await records.write(recordKey(username), JSON.stringify({ ...record, cards: [...cards] }));
      }
    });
  return lastSave;
}
