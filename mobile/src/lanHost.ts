export function lanHostFromUri(value: string): string | undefined {
  const cleaned = String(value ?? "")
    .replace(/^exps?:\/\//i, "")
    .replace(/^https?:\/\//i, "");
  const host = cleaned.split("/")[0].split("?")[0].split(":")[0].trim();
  if (!host || host === "localhost" || host === "127.0.0.1") {
    return undefined;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return host;
  }
  return undefined;
}
