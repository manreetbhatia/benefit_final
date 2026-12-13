export const MISSING_API_URL = "Set the API address first.";
export const UNREACHABLE_API =
  "Could not reach the API. Check the address and that the server is running.";

export type IdentifyHit = {
  found: boolean;
  item: string;
  kind: string | null;
  detail: string;
};

export function apiBaseUrl(): string {
  return String(process.env.EXPO_PUBLIC_API_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
}

export function identifyErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === MISSING_API_URL) {
    return MISSING_API_URL;
  }
  if (isUnreachable(error)) {
    return UNREACHABLE_API;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return UNREACHABLE_API;
}

export async function identifyItem(imageBase64: string, baseUrl = apiBaseUrl()): Promise<IdentifyHit> {
  const base = baseUrl.trim().replace(/\/+$/, "");
  if (!base) {
    throw new Error(MISSING_API_URL);
  }
  let response: Response;
  try {
    response = await fetch(`${base}/identify-item`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: imageBase64 }),
    });
  } catch (error) {
    throw new Error(identifyErrorMessage(error));
  }
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    body = {};
  }
  if (!response.ok) {
    throw new Error(detailOf(body, response.status));
  }
  const item = typeof body.item === "string" ? body.item.trim() : "";
  const kind = typeof body.kind === "string" ? body.kind : null;
  const found = Boolean(body.found) && Boolean(item);
  return {
    found,
    item: found ? item : "",
    kind: found ? kind : null,
    detail: typeof body.detail === "string" && body.detail.trim() ? body.detail : "This photo is not a product to buy.",
  };
}

function detailOf(body: Record<string, unknown>, status: number): string {
  const detail = body.detail;
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  return `Identify failed (${status}).`;
}

function isUnreachable(error: unknown): boolean {
  if (error instanceof TypeError) {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /network request failed|failed to fetch|could not connect|econnrefused|network error/i.test(message);
}
