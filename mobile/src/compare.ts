import benefitFile from "../data/benefits_data.json" with { type: "json" };

export type Benefit = {
  issuer: string;
  card_name: string;
  benefit_type: string;
  coverage_window_days: number | null;
  delay_threshold_hours: number | null;
  max_coverage_amount: number;
  max_annual_amount: number | null;
  eligible_categories: string[];
  exclusions: string[];
  claim_filing_deadline_days: number | null;
  payment_requirement: string;
};

export type CardChoice = {
  issuer: string;
  card_name: string;
};

type View = {
  status: string;
  window_days: number | null;
  delay_hours: number | null;
  cap: number | null;
  annual: number | null;
  payment: string | null;
  covers_full_price: boolean | null;
  coverage_fraction: number;
  points: number;
};

export type CardRow = {
  issuer: string;
  card_name: string;
  label: string;
  in_table: boolean;
  score: number;
  lines: string[];
};

export type Comparison = {
  amount: number | null;
  category: string | null;
  item: string;
  merchant: string | null;
  size: string | null;
  notes: string[];
  cards: CardRow[];
  winners: CardRow[];
  headline: string;
  detail: string;
  because: string[];
};

const PURCHASE_WINDOW_POINTS = 40;
const PURCHASE_WINDOW_DAYS = 120;
const PURCHASE_COVERAGE_POINTS = 40;
const PURCHASE_CAP_CEILING = 10000;
const PURCHASE_FILING_POINTS = 5;
const RETURN_WINDOW_POINTS = 15;
const RETURN_WINDOW_DAYS = 90;
const RETURN_COVERAGE_POINTS = 20;
const RETURN_CAP_CEILING = 500;
const RETURN_FILING_POINTS = 3;
const RETURN_FULL_PAYMENT_PENALTY = 2;
const TRIP_SOONEST_HOURS = 6;
const TRIP_THRESHOLD_POINTS = 40;
const TRIP_COVERAGE_POINTS = 30;
const TRIP_CAP_CEILING = 500;
const TRIP_FILING_POINTS = 5;
const TRIP_FULL_PAYMENT_PENALTY = 3;
const FILING_DAYS = 90;

const USED_EXCLUSION = "used_or_pre_owned_items";
const FINAL_SALE_EXCLUSION = "items_sold_as_is_or_final_sale";

const CATEGORY_TERMS: Record<string, string[]> = {
  electronics: [
    "tv",
    "television",
    "laptop",
    "phone",
    "smartphone",
    "iphone",
    "camera",
    "headphone",
    "monitor",
    "computer",
    "tablet",
    "speaker",
    "console",
    "playstation",
    "xbox",
  ],
  appliances: ["fridge", "refrigerator", "washer", "dryer", "dishwasher", "microwave", "oven", "appliance"],
  clothing: ["shirt", "shoe", "shoes", "dress", "jacket", "jeans", "clothing", "pants"],
  jewelry: ["ring", "necklace", "bracelet", "jewelry", "jewellery"],
  household_goods: ["furniture", "sofa", "couch", "mattress", "lamp", "rug"],
  common_carrier_travel: ["flight", "airline", "airfare", "train ticket", "amtrak", "plane ticket"],
};

export const PURCHASE_KINDS: { value: string; label: string }[] = [
  { value: "electronics", label: "Electronics" },
  { value: "appliances", label: "Appliances" },
  { value: "clothing", label: "Clothing" },
  { value: "jewelry", label: "Jewelry" },
  { value: "household_goods", label: "Household goods" },
  { value: "common_carrier_travel", label: "A flight or train" },
];

export const BENEFITS = benefitFile.benefits as Benefit[];

export function cardKey(issuer: string, cardName: string): string {
  return `${issuer}::${cardName}`;
}

export function availableCards(benefits: Benefit[] = BENEFITS): CardChoice[] {
  const seen: CardChoice[] = [];
  for (const benefit of benefits) {
    if (!seen.some((card) => card.issuer === benefit.issuer && card.card_name === benefit.card_name)) {
      seen.push({ issuer: benefit.issuer, card_name: benefit.card_name });
    }
  }
  return seen;
}

export function money(value: number): string {
  if (Math.abs(value - Math.round(value)) < 0.001) {
    return `$${Math.round(value).toLocaleString("en-US")}`;
  }
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const MS_PER_DAY = 86_400_000;

/** Days of purchase protection still open on a recorded buy. */
export function purchaseWindowLeft(
  issuer: string,
  cardName: string,
  date: string,
  asOf: Date = new Date(),
  benefits: Benefit[] = BENEFITS,
): string | null {
  const benefit = benefits.find(
    (row) => row.issuer === issuer && row.card_name === cardName && row.benefit_type === "purchase_protection",
  );
  const windowDays = benefit?.coverage_window_days;
  if (!windowDays) {
    return "No purchase protection on this card";
  }
  const bought = Date.parse(`${date}T12:00:00`);
  if (!Number.isFinite(bought)) {
    return null;
  }
  const remaining = Math.ceil((bought + windowDays * MS_PER_DAY - asOf.getTime()) / MS_PER_DAY);
  if (remaining < 0) {
    return "Purchase protection has ended";
  }
  if (remaining === 0) {
    return "Last day of purchase protection";
  }
  return `${remaining} day${remaining === 1 ? "" : "s"} of purchase protection left`;
}

function hasTerm(text: string, term: string): boolean {
  const haystack = text.toLowerCase();
  const needle = term.toLowerCase();
  let from = 0;
  while (from <= haystack.length - needle.length) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) {
      return false;
    }
    const before = at === 0 ? " " : haystack[at - 1];
    const after = at + needle.length >= haystack.length ? " " : haystack[at + needle.length];
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) {
      return true;
    }
    from = at + 1;
  }
  return false;
}

function isUnrelated(prompt: string): boolean {
  const text = prompt.trim();
  if (!text) {
    return true;
  }
  if (categoryOf(text)) {
    return false;
  }
  if (/\b(buy|buying|bought|purchase|purchasing|purchased|order|ordering|ordered|shop|shopping)\b/i.test(text)) {
    return false;
  }
  if (
    /\b(purchase protection|purchase security|return protection|return policy|trip delay|extended warranty|rental car|auto rental|baggage|luggage)\b/i.test(
      text,
    )
  ) {
    return false;
  }
  return true;
}

function categoryOf(text: string): string | null {
  const lowered = ` ${text.toLowerCase()} `;
  let best: { hits: number; name: string } | null = null;
  for (const [name, terms] of Object.entries(CATEGORY_TERMS)) {
    const hits = terms.filter((term) => hasTerm(lowered, term)).length;
    if (hits && (!best || hits > best.hits)) {
      best = { hits, name };
    }
  }
  return best ? best.name : null;
}

function merchantOf(text: string): string | null {
  const match = text.trim().match(/\b(?:from|at)\s+(.+)$/i);
  if (!match) {
    return null;
  }
  const merchant = match[1].trim().replace(/[.\s]+$/, "");
  return merchant || null;
}

function itemOf(text: string): string {
  const withoutStore = text.trim().replace(/\b(?:from|at)\s+.+$/i, "");
  const withoutLead = withoutStore
    .trim()
    .replace(/^(?:i\s+)?(?:want\s+to\s+|would\s+like\s+to\s+|need\s+to\s+)?buy\s+(?:an?\s+)?/i, "");
  const cleaned = withoutLead.replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "");
  return cleaned || text.trim();
}

function sizeOf(text: string): string | null {
  const match = text.match(/(\d+(?:\.\d+)?)\s*(?:-?\s*)?(inch|inches|"|in)\b/i);
  if (!match) {
    return null;
  }
  let number = match[1];
  if (number.endsWith(".0")) {
    number = number.slice(0, -2);
  }
  return `${number} inches`;
}

function amountOf(text: string): number | null {
  const match = text.match(/\$\s*([0-9][0-9,]*(?:\.\d{1,2})?)/);
  if (!match) {
    return null;
  }
  return Number(match[1].replace(/,/g, ""));
}

function blank(status: string): View {
  return {
    status,
    window_days: null,
    delay_hours: null,
    cap: null,
    annual: null,
    payment: null,
    covers_full_price: null,
    coverage_fraction: 0,
    points: 0,
  };
}

function coverageFraction(cap: number, amount: number | null, ceiling: number): number {
  if (amount === null || amount <= 0) {
    return Math.min(cap, ceiling) / ceiling;
  }
  return Math.min(cap, amount) / amount;
}

function filingPoints(benefit: Benefit, weight: number): number {
  const deadline = benefit.claim_filing_deadline_days || 0;
  return (Math.min(deadline, FILING_DAYS) / FILING_DAYS) * weight;
}

function findBenefit(benefits: Benefit[], issuer: string, cardName: string, benefitType: string): Benefit | undefined {
  return benefits.find(
    (benefit) =>
      benefit.issuer === issuer && benefit.card_name === cardName && benefit.benefit_type === benefitType,
  );
}

function scorePurchase(benefit: Benefit | undefined, category: string | null, amount: number | null, usedItem: boolean): View {
  if (!benefit) {
    return blank("not_offered");
  }
  if (!category || !benefit.eligible_categories.includes(category)) {
    return blank("category_not_covered");
  }
  if (usedItem && benefit.exclusions.includes(USED_EXCLUSION)) {
    return blank("excluded");
  }
  const cap = Number(benefit.max_coverage_amount);
  const fraction = coverageFraction(cap, amount, PURCHASE_CAP_CEILING);
  const window = Number(benefit.coverage_window_days);
  const points =
    (Math.min(window, PURCHASE_WINDOW_DAYS) / PURCHASE_WINDOW_DAYS) * PURCHASE_WINDOW_POINTS +
    fraction * PURCHASE_COVERAGE_POINTS +
    filingPoints(benefit, PURCHASE_FILING_POINTS);
  return {
    ...blank("applies"),
    window_days: window,
    cap,
    annual: benefit.max_annual_amount,
    payment: benefit.payment_requirement,
    covers_full_price: amount === null || cap + 1e-6 >= amount,
    coverage_fraction: fraction,
    points,
  };
}

function scoreReturn(benefit: Benefit | undefined, category: string | null, amount: number | null, finalSale: boolean): View {
  if (!benefit) {
    return blank("not_offered");
  }
  if (!category || !benefit.eligible_categories.includes(category)) {
    return blank("category_not_covered");
  }
  if (finalSale && benefit.exclusions.includes(FINAL_SALE_EXCLUSION)) {
    return blank("excluded");
  }
  const cap = Number(benefit.max_coverage_amount);
  const fraction = coverageFraction(cap, amount, RETURN_CAP_CEILING);
  const window = Number(benefit.coverage_window_days);
  let points =
    (Math.min(window, RETURN_WINDOW_DAYS) / RETURN_WINDOW_DAYS) * RETURN_WINDOW_POINTS +
    fraction * RETURN_COVERAGE_POINTS +
    filingPoints(benefit, RETURN_FILING_POINTS);
  if (benefit.payment_requirement === "full_amount_on_card") {
    points -= RETURN_FULL_PAYMENT_PENALTY;
  }
  return {
    ...blank("applies"),
    window_days: window,
    cap,
    annual: benefit.max_annual_amount,
    payment: benefit.payment_requirement,
    covers_full_price: amount === null || cap + 1e-6 >= amount,
    coverage_fraction: fraction,
    points,
  };
}

function scoreTrip(benefit: Benefit | undefined, amount: number | null): View {
  if (!benefit || benefit.delay_threshold_hours == null) {
    return blank("not_offered");
  }
  const cap = Number(benefit.max_coverage_amount);
  const threshold = Number(benefit.delay_threshold_hours);
  const fraction = coverageFraction(cap, amount, TRIP_CAP_CEILING);
  let points =
    (TRIP_SOONEST_HOURS / threshold) * TRIP_THRESHOLD_POINTS +
    fraction * TRIP_COVERAGE_POINTS +
    filingPoints(benefit, TRIP_FILING_POINTS);
  if (benefit.payment_requirement === "full_amount_on_card") {
    points -= TRIP_FULL_PAYMENT_PENALTY;
  }
  return {
    ...blank("applies"),
    delay_hours: threshold,
    cap,
    annual: benefit.max_annual_amount,
    payment: benefit.payment_requirement,
    covers_full_price: amount === null || cap + 1e-6 >= amount,
    coverage_fraction: fraction,
    points,
  };
}

function yearly(annual: number | null): string {
  return annual ? `${money(annual)} per year` : "no yearly cap stated";
}

function describePurchase(view: View, amount: number | null): string {
  if (view.status === "not_offered") {
    return "Purchase protection: this card does not offer it.";
  }
  if (view.status === "category_not_covered") {
    return "Purchase protection: this category is not covered.";
  }
  if (view.status === "excluded") {
    return "Purchase protection: used or refurbished items are excluded.";
  }
  let sentence = `Purchase protection: ${view.window_days} days, up to ${money(view.cap || 0)} per item, ${yearly(view.annual)}.`;
  if (amount && view.covers_full_price) {
    sentence += ` That covers the full ${money(amount)} price.`;
  } else if (amount) {
    sentence += ` That is below the ${money(amount)} price, so a claim would be partial.`;
  }
  if (view.payment === "full_amount_on_card") {
    sentence += " The full purchase must be charged to the card.";
  }
  return sentence;
}

function describeReturn(view: View, amount: number | null): string {
  if (view.status === "not_offered") {
    return "Return protection: this card does not offer it.";
  }
  if (view.status === "category_not_covered") {
    return "Return protection: this category is not covered.";
  }
  if (view.status === "excluded") {
    return "Return protection: final-sale and as-is items are excluded.";
  }
  let sentence = `Return protection: ${view.window_days} days, up to ${money(view.cap || 0)} per item, ${yearly(view.annual)}.`;
  if (amount && view.covers_full_price) {
    sentence += ` That covers the full ${money(amount)} price.`;
  } else if (amount) {
    sentence += ` That is below the ${money(amount)} price, so a reimbursement would be partial.`;
  }
  if (view.payment === "full_amount_on_card") {
    sentence += " The full purchase must be charged to the card.";
  }
  return sentence;
}

function describeTrip(view: View): string {
  if (view.status === "not_offered") {
    return "Trip delay: this card does not offer it.";
  }
  if (view.status !== "applies") {
    return "Trip delay: this fare is not covered.";
  }
  let sentence = `Trip delay: reimbursement starts at ${view.delay_hours} hours, up to ${money(view.cap || 0)} per trip.`;
  sentence +=
    view.payment === "full_amount_on_card"
      ? " The full fare must be charged to the card."
      : " Part of the fare on the card is enough.";
  return sentence;
}

function writtenRule(benefit: Benefit | undefined, label: string): string {
  if (!benefit) {
    return `${label}: this card does not offer it.`;
  }
  if (benefit.benefit_type === "trip_delay_insurance") {
    return `${label}: starts at ${benefit.delay_threshold_hours} hours, up to ${money(Number(benefit.max_coverage_amount))} per trip.`;
  }
  return `${label}: ${benefit.coverage_window_days} days, up to ${money(Number(benefit.max_coverage_amount))} per item, ${yearly(benefit.max_annual_amount)}.`;
}

function joinNames(rows: CardRow[]): string {
  const labels = rows.map((row) => row.label);
  if (labels.length === 0) {
    return "";
  }
  if (labels.length === 1) {
    return labels[0];
  }
  if (labels.length === 2) {
    return `${labels[0]} and ${labels[1]}`;
  }
  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

type Scored = CardRow & {
  purchase: View;
  secondary: View;
};

function because(winner: Scored, others: Scored[], amount: number | null, focus: string): string[] {
  const lines: string[] = [];
  const purchase = winner.purchase;
  const secondary = winner.secondary;
  if (focus === "trip") {
    lines.push(
      "This is a common-carrier fare, so the ranking uses trip-delay insurance rather than purchase or return protection.",
    );
    if (secondary.status === "applies") {
      const slower = others.filter(
        (row) => row.secondary.status === "applies" && (row.secondary.delay_hours || 0) > (secondary.delay_hours || 0),
      );
      if (slower.length) {
        lines.push(`Reimbursement starts at ${secondary.delay_hours} hours, sooner than ${joinNames(slower)}.`);
      }
      const fullFare = others.filter(
        (row) =>
          row.secondary.status === "applies" &&
          row.secondary.payment === "full_amount_on_card" &&
          secondary.payment !== "full_amount_on_card",
      );
      if (fullFare.length) {
        lines.push(`${joinNames(fullFare)} requires the full fare on the card. This card does not.`);
      }
    }
  } else {
    if (purchase.status === "excluded") {
      lines.push("Purchase protection excludes used or refurbished items, so the ranking uses return protection.");
    } else if (purchase.status === "applies" && others.length) {
      const applying = others.filter((row) => row.purchase.status === "applies");
      const shorter = applying.filter((row) => (row.purchase.window_days || 0) < (purchase.window_days || 0));
      if (applying.length && shorter.length === applying.length) {
        lines.push(`Purchase protection lasts ${purchase.window_days} days, longer than the other cards.`);
      }
      if (amount && purchase.covers_full_price) {
        const partial = applying.filter((row) => !row.purchase.covers_full_price);
        if (partial.length) {
          lines.push(
            `The ${money(amount)} price fits under its ${money(purchase.cap || 0)} cap. ${joinNames(partial)} would cover only part of a theft or damage claim.`,
          );
        }
      } else if (amount && !purchase.covers_full_price) {
        lines.push(
          `Its purchase-protection cap of ${money(purchase.cap || 0)} is still below the ${money(amount)} price, so a claim would be partial.`,
        );
      }
    }
    if (secondary.status === "excluded") {
      lines.push("Return protection does not cover a final-sale or as-is item, so it was left out.");
    } else if (secondary.status === "not_offered") {
      lines.push("This card does not offer return protection.");
    } else if (secondary.status === "applies") {
      const missing = others.filter((row) => row.secondary.status === "not_offered");
      if (missing.length) {
        lines.push(`${joinNames(missing)} ${missing.length === 1 ? "does" : "do"} not offer return protection.`);
      }
      if (amount && secondary.covers_full_price) {
        const partial = others.filter((row) => row.secondary.status === "applies" && !row.secondary.covers_full_price);
        if (partial.length) {
          lines.push(
            `Its return cap of ${money(secondary.cap || 0)} covers the full price. ${joinNames(partial)} would not.`,
          );
        }
      }
      const higher = others.filter(
        (row) => row.secondary.status === "applies" && (row.secondary.cap || 0) < (secondary.cap || 0),
      );
      if (higher.length && !(amount && secondary.covers_full_price)) {
        lines.push(`Its return cap of ${money(secondary.cap || 0)} is higher than ${joinNames(higher)}.`);
      }
      const fullPurchase = others.filter(
        (row) =>
          row.secondary.status === "applies" &&
          row.secondary.payment === "full_amount_on_card" &&
          secondary.payment !== "full_amount_on_card",
      );
      if (fullPurchase.length) {
        lines.push(
          `${joinNames(fullPurchase)} requires the full purchase on the card before return protection applies. This card does not.`,
        );
      }
    }
  }
  lines.push(
    "No uploaded guide for these cards states a discount on a later purchase, so that did not change the rank.",
  );
  return lines;
}

export function compareCards(
  prompt: string,
  cards: CardChoice[],
  benefits: Benefit[] = BENEFITS,
  amount?: number | null,
  categoryOverride?: string | null,
): Comparison {
  const notes: string[] = [];
  const lowered = prompt.toLowerCase();
  if (/\b(used|refurbished|pre-owned|preowned)\b/.test(lowered)) {
    notes.push(
      "The wording says this item is used or refurbished. These guides exclude used or pre-owned items from purchase protection.",
    );
  }
  if (/\b(final sale|as-is|as is)\b/.test(lowered)) {
    notes.push("The wording says final sale or as-is. Return protection excludes items sold that way.");
  }
  const parsedAmount = amount != null && amount > 0 ? amount : amountOf(prompt);
  const chosenCategory =
    categoryOverride && Object.prototype.hasOwnProperty.call(CATEGORY_TERMS, categoryOverride) ? categoryOverride : null;
  if (isUnrelated(prompt) && !chosenCategory) {
    return {
      amount: parsedAmount,
      category: null,
      item: itemOf(prompt),
      merchant: merchantOf(prompt),
      size: sizeOf(prompt),
      notes,
      cards: [],
      winners: [],
      headline: "Not a purchase",
      detail: "This text does not describe something to buy, so no card was ranked.",
      because: ["Name an item to buy, such as a television, a jacket, or a flight."],
    };
  }
  const category = chosenCategory ?? categoryOf(prompt);
  const usedItem = notes.some((note) => note.toLowerCase().includes("used or refurbished"));
  const finalSale = notes.some((note) => note.toLowerCase().includes("final sale"));
  const focus = category === "common_carrier_travel" ? "trip" : "goods";
  const known = category !== null;

  const rows: Scored[] = cards.map((card) => {
    const purchaseBenefit = findBenefit(benefits, card.issuer, card.card_name, "purchase_protection");
    const returnBenefit = findBenefit(benefits, card.issuer, card.card_name, "return_protection");
    const tripBenefit = findBenefit(benefits, card.issuer, card.card_name, "trip_delay_insurance");
    const inTable = Boolean(purchaseBenefit || returnBenefit || tripBenefit);
    let purchase = blank("unranked");
    let secondary = blank("unranked");
    let lines: string[];
    let score = 0;
    if (!known || !inTable) {
      lines = [
        writtenRule(purchaseBenefit, "Purchase protection"),
        writtenRule(returnBenefit, "Return protection"),
        "Later purchase: no uploaded page states a discount.",
      ];
      if (!inTable) {
        lines.unshift("This card is not in the benefit rule table, so it was not ranked.");
      }
    } else if (focus === "trip") {
      purchase = scorePurchase(purchaseBenefit, category, parsedAmount, usedItem);
      secondary = scoreTrip(tripBenefit, parsedAmount);
      lines = [describeTrip(secondary), "Later purchase: no uploaded page states a discount."];
      score = secondary.points;
    } else {
      purchase = scorePurchase(purchaseBenefit, category, parsedAmount, usedItem);
      secondary = scoreReturn(returnBenefit, category, parsedAmount, finalSale);
      lines = [
        describePurchase(purchase, parsedAmount),
        describeReturn(secondary, parsedAmount),
        "Later purchase: no uploaded page states a discount.",
      ];
      score = purchase.points + secondary.points;
    }
    return {
      issuer: card.issuer,
      card_name: card.card_name,
      label: `${card.issuer} ${card.card_name}`,
      in_table: inTable,
      score: Math.round(score * 10000) / 10000,
      lines,
      purchase,
      secondary,
    };
  });

  rows.sort((left, right) => {
    if (!known) {
      return left.issuer.localeCompare(right.issuer) || left.card_name.localeCompare(right.card_name);
    }
    return (
      right.score - left.score ||
      right.purchase.coverage_fraction - left.purchase.coverage_fraction ||
      right.secondary.coverage_fraction - left.secondary.coverage_fraction ||
      (right.purchase.window_days || 0) - (left.purchase.window_days || 0) ||
      left.issuer.localeCompare(right.issuer) ||
      left.card_name.localeCompare(right.card_name)
    );
  });

  const ranked = rows.filter((row) => known && row.in_table);
  let headline = "Need more detail";
  let detail = "Name the kind of item, such as a television, a jacket, or a flight.";
  let reasons = [
    "The comparison ranks a card only when the item matches a covered category.",
    "The figures below are each card's written rules. They are not a yes for this purchase.",
  ];
  let winners: Scored[] = [];
  if (known && ranked.length === 0) {
    detail = "None of the selected cards are in the benefit rule table.";
    reasons = ["Add a card whose purchase, return, or trip-delay rules are stored."];
  } else if (ranked.length) {
    const best = ranked[0].score;
    winners = ranked.filter((row) => Math.abs(row.score - best) < 1e-6);
    const others = ranked.filter((row) => !winners.includes(row));
    if (winners.length > 1) {
      headline = "Even match";
      detail = joinNames(winners);
      reasons = [
        `${joinNames(winners)} match on the written rules, so neither is a better choice.`,
        ...because(winners[0], others, parsedAmount, focus),
      ];
    } else {
      headline = "Best card";
      detail =
        ranked.length === 1 ? `${winners[0].label}. It is the only card on this account.` : winners[0].label;
      reasons = because(winners[0], others, parsedAmount, focus);
    }
  }

  return {
    amount: parsedAmount,
    category,
    item: itemOf(prompt),
    merchant: merchantOf(prompt),
    size: sizeOf(prompt),
    notes,
    cards: rows,
    winners,
    headline,
    detail,
    because: reasons,
  };
}
