import { serviceUrls } from "./apiHost";
import type { CardChoice, Comparison } from "./compare";
import { identifyErrorMessage, UNREACHABLE_API } from "./identify";

export async function compareOnServer(
  prompt: string,
  cards: CardChoice[],
  amount: number | null,
  kind: string | null,
): Promise<Comparison> {
  const urls = serviceUrls();
  let lastError: unknown = new Error(UNREACHABLE_API);
  for (const base of urls) {
    try {
      return await compareOnce(base, prompt, cards, amount, kind);
    } catch (error) {
      lastError = error;
      if (identifyErrorMessage(error) !== UNREACHABLE_API) {
        throw error;
      }
    }
  }
  throw lastError;
}

async function compareOnce(
  base: string,
  prompt: string,
  cards: CardChoice[],
  amount: number | null,
  kind: string | null,
): Promise<Comparison> {
  let response: Response;
  try {
    response = await fetch(`${base}/compare-cards`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        cards,
        amount,
        kind: kind || null,
      }),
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
    const detail = body.detail;
    throw new Error(typeof detail === "string" && detail.trim() ? detail : `Compare failed (${response.status}).`);
  }
  return comparisonFromApi(body);
}

function comparisonFromApi(body: Record<string, unknown>): Comparison {
  const cards = Array.isArray(body.cards) ? body.cards.map(rowFromApi) : [];
  const winners = Array.isArray(body.winners) ? body.winners.map(rowFromApi) : [];
  return {
    amount: typeof body.amount === "number" ? body.amount : null,
    category: typeof body.category === "string" ? body.category : null,
    item: typeof body.item === "string" ? body.item : "",
    merchant: typeof body.merchant === "string" ? body.merchant : null,
    size: typeof body.size === "string" ? body.size : null,
    notes: stringList(body.notes),
    cards,
    winners,
    headline: typeof body.headline === "string" ? body.headline : "",
    detail: typeof body.detail === "string" ? body.detail : "",
    because: stringList(body.because),
  };
}

function rowFromApi(value: unknown) {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    issuer: String(row.issuer ?? ""),
    card_name: String(row.card_name ?? ""),
    label: String(row.label ?? ""),
    in_table: Boolean(row.in_table),
    score: typeof row.score === "number" ? row.score : 0,
    lines: stringList(row.lines),
  };
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}
