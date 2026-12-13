import Constants from "expo-constants";
import { NativeModules, Platform } from "react-native";

import { apiBaseUrl } from "./identify";
import { lanHostFromUri } from "./lanHost";

export { lanHostFromUri };

const API_PORT = 8000;

export function serviceUrl(): string {
  return serviceUrls()[0] ?? `http://127.0.0.1:${API_PORT}`;
}

export function serviceUrls(): string[] {
  const urls: string[] = [];
  const push = (url: string) => {
    const next = url.replace(/\/+$/, "");
    if (next && !urls.includes(next)) {
      urls.push(next);
    }
  };
  const explicit = apiBaseUrl();
  if (explicit) {
    push(explicit);
  }
  for (const host of bundlerHosts()) {
    push(`http://${host}:${API_PORT}`);
  }
  push(`http://127.0.0.1:${API_PORT}`);
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.hostname) {
    const pageHost = lanHostFromUri(window.location.hostname);
    if (pageHost) {
      push(`http://${pageHost}:${API_PORT}`);
    }
  }
  return urls;
}

function bundlerHosts(): string[] {
  const extra = Constants.expoConfig?.extra as { debuggerHost?: string } | undefined;
  const constants = Constants as typeof Constants & {
    experienceUrl?: string;
    linkingUri?: string;
    manifest?: { debuggerHost?: string; hostUri?: string };
    manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } };
  };
  const raw = [
    Constants.expoGoConfig?.debuggerHost,
    constants.linkingUri,
    Constants.expoConfig?.hostUri,
    extra?.debuggerHost,
    constants.experienceUrl,
    constants.manifest?.debuggerHost,
    constants.manifest?.hostUri,
    constants.manifest2?.extra?.expoGo?.debuggerHost,
    NativeModules.SourceCode?.scriptURL,
  ];
  const hosts: string[] = [];
  for (const value of raw) {
    const host = lanHostFromUri(String(value ?? ""));
    if (host && !hosts.includes(host)) {
      hosts.push(host);
    }
  }
  return hosts;
}
