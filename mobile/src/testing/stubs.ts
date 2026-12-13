// Stand-ins for the phone modules, so the account code can run under `node --test`.
import { createHash, randomBytes } from "node:crypto";

export const keychain = new Map<string, string>();
export const appStorage = new Map<string, string>();

// react-native
export const Platform = { OS: "ios" };

// expo-crypto
export const CryptoDigestAlgorithm = { SHA256: "SHA-256" };

export function getRandomBytes(count: number): Uint8Array {
  return new Uint8Array(randomBytes(count));
}

export async function digestStringAsync(_algorithm: string, data: string): Promise<string> {
  return createHash("sha256").update(data, "utf8").digest("hex");
}

// expo-secure-store
export async function getItemAsync(key: string): Promise<string | null> {
  return keychain.get(key) ?? null;
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  if (!/^[\w.-]+$/.test(key)) {
    throw new Error(`Invalid key: ${key}`);
  }
  keychain.set(key, value);
}

// @react-native-async-storage/async-storage
export default {
  getItem: async (key: string) => appStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void appStorage.set(key, value),
  removeItem: async (key: string) => void appStorage.delete(key),
};
