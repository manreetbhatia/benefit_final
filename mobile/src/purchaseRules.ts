export type PurchaseDraft = {
  item: string;
  merchant: string;
  amount: string;
  date: string;
  /** Empty when no card has been chosen. */
  card: string;
};

export type CleanPurchase = {
  item: string;
  merchant: string;
  amount: number;
  date: string;
};

const EARLIEST_YEAR = 1900;
const LATEST_YEAR = 2100;

export function cleanText(value: string): string {
  return value.split(/\s+/).filter(Boolean).join(" ");
}

/** Dollars and cents. `$` and commas are ignored. `null` when it is not a number. */
export function parseAmount(value: string): number | null {
  const cleaned = value.trim().replace(/[$,\s]/g, "");
  if (!/^-?\d*\.?\d+$/.test(cleaned)) {
    return null;
  }
  const amount = Number(cleaned);
  if (!Number.isFinite(amount)) {
    return null;
  }
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/** A real calendar day as `YYYY-MM-DD`, or `null`. */
export function parseDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < EARLIEST_YEAR || year > LATEST_YEAR || month < 1 || month > 12) {
    return null;
  }
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day < 1 || day > days[month - 1]) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** The desktop checks, then the date and card the phone form adds. */
export function purchaseProblem(draft: PurchaseDraft): string | null {
  if (!cleanText(draft.item) || !cleanText(draft.merchant)) {
    return "Enter what was bought and which store.";
  }
  const amount = parseAmount(draft.amount);
  if (amount === null) {
    return "Enter the amount as a number.";
  }
  if (amount <= 0) {
    return "Amount must be greater than zero.";
  }
  if (!parseDate(draft.date)) {
    return "Enter the date as YYYY-MM-DD.";
  }
  if (!draft.card) {
    return "Choose the card you used.";
  }
  return null;
}

export function cleanPurchase(draft: PurchaseDraft): CleanPurchase | null {
  if (purchaseProblem(draft)) {
    return null;
  }
  return {
    item: cleanText(draft.item),
    merchant: cleanText(draft.merchant),
    amount: parseAmount(draft.amount) ?? 0,
    date: parseDate(draft.date) ?? "",
  };
}
