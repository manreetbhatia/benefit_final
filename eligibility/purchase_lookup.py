"""Turn a shopping sentence into passages from the uploaded benefit guides.

The quotes come from the PDF index. This module does not fill in dollar
amounts from benefits_data.json, and it does not invent a next-purchase
discount when no guide page states one.
"""

from __future__ import annotations

import logging
import re
from typing import Any

logger = logging.getLogger("uvicorn.error")


CATEGORY_TERMS: dict[str, tuple[str, ...]] = {
    "electronics": (
        "tv",
        "television",
        "laptop",
        "phone",
        "iphone",
        "camera",
        "headphone",
        "headphones",
        "earbuds",
        "earbud",
        "monitor",
        "computer",
        "tablet",
        "speaker",
        "console",
        "playstation",
        "xbox",
        "smartphone",
        "smartwatch",
        "cellphone",
        "mobile phone",
        "printer",
        "keyboard",
        "router",
    ),
    "appliances": (
        "fridge",
        "refrigerator",
        "washer",
        "dryer",
        "dishwasher",
        "microwave",
        "oven",
        "appliance",
        "vacuum",
        "heater",
    ),
    "clothing": (
        "shirt",
        "shoe",
        "shoes",
        "dress",
        "jacket",
        "jeans",
        "clothing",
        "pants",
        "coat",
        "sneakers",
        "boots",
        "hoodie",
    ),
    "jewelry": ("ring", "necklace", "bracelet", "jewelry", "jewellery", "watch"),
    "household_goods": ("furniture", "sofa", "couch", "mattress", "lamp", "rug", "chair", "table", "desk", "bed"),
    "common_carrier_travel": (
        "flight",
        "airline",
        "airfare",
        "train ticket",
        "amtrak",
        "plane ticket",
    ),
}

TOPIC_QUERIES: tuple[tuple[str, str], ...] = (
    (r"\b(flight|airline|airfare|amtrak|plane ticket|train ticket)\b", "trip_delay_insurance"),
    (r"\brental car\b|\brental vehicle\b|\bauto rental\b", "auto_rental"),
    (r"\bwarranty\b", "extended_warranty"),
    (r"\b(luggage|baggage)\b", "baggage_delay"),
)

OFFER_RE = re.compile(
    r"\b(discount|statement credit|next purchase|percent off|%\s*off)\b",
    flags=re.IGNORECASE,
)

PURCHASE_RE = re.compile(
    r"\b(buy|buying|bought|purchase|purchasing|purchased|order|ordering|ordered|shop|shopping)\b",
    flags=re.IGNORECASE,
)

BENEFIT_QUESTION_RE = re.compile(
    r"\b(purchase protection|purchase security|return protection|return policy|"
    r"trip delay|extended warranty|rental car|auto rental|baggage|luggage)\b",
    flags=re.IGNORECASE,
)

VAGUE_ITEMS = {
    "something",
    "something nice",
    "anything",
    "stuff",
    "item",
    "an item",
    "a thing",
    "thing",
}

PERISHABLE_RE = re.compile(
    r"\b(groceries|grocery|food|perishable|milk|produce|snack|snacks)\b",
    flags=re.IGNORECASE,
)

SCORE_FLOOR = 0.015
SEARCH_DEPTH = 40
QUOTE_CHARS = 900

SECTION_NAMES = {
    "purchase_protection",
    "return_protection",
    "trip_delay_insurance",
    "extended_warranty",
    "auto_rental",
    "baggage_delay",
    "lost_luggage",
}

HEADING_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("purchase_protection", re.compile(r"(?i)\b(?:purchase protection|purchase security|damage\s*(?:and|&)\s*theft(?:\s+purchase protection)?)\b")),
    ("return_protection", re.compile(r"(?i)\breturn protection\b")),
    ("trip_delay_insurance", re.compile(r"(?i)\btrip delay(?: reimbursement| insurance)?\b")),
    ("extended_warranty", re.compile(r"(?i)\bextended warranty(?: protection)?\b")),
    ("auto_rental", re.compile(r"(?i)\bauto rental(?: coverage| collision damage waiver)?\b")),
    ("baggage_delay", re.compile(r"(?i)\bbaggage delay(?: insurance)?\b")),
    ("lost_luggage", re.compile(r"(?i)\blost luggage reimbursement\b")),
)

BOUNDARY_RE = re.compile(
    r"(?i)\b(?:roadside assistance|roadside dispatch|travel accident insurance|"
    r"travel and emergency assistance|trip cancellation(?: and|/)?\s*interruption(?: insurance)?|"
    r"additional terms|cellular telephone protection|emergency evacuation|emergency medical|"
    r"privacy notice|benefit contact information)\b"
)

DEDICATED_GUIDE_MARKERS = (
    "purchase_protection",
    "return_protection",
    "trip_delay",
)

DEFINITIONS_RE = re.compile(r"(?i)^\s*(?:\d+\s+)?definitions\b")


def guide_cards(retriever: Any) -> list[tuple[str, str]]:
    seen: list[tuple[str, str]] = []
    for chunk in retriever.chunks:
        pair = (chunk["issuer"], chunk["card_name"])
        if pair not in seen:
            seen.append(pair)
    return seen


def _category(text: str) -> str | None:
    lowered = f" {text.lower()} "
    best: tuple[int, str] | None = None
    for name, terms in CATEGORY_TERMS.items():
        hits = 0
        for term in terms:
            if re.search(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])", lowered):
                hits += 1
        if hits and (best is None or hits > best[0]):
            best = (hits, name)
    return None if best is None else best[1]


def _merchant(text: str) -> str | None:
    match = re.search(r"\b(?:from|at)\s+(.+)$", text.strip(), flags=re.IGNORECASE)
    if not match:
        return None
    merchant = match.group(1).strip(" .")
    return merchant or None


def _item(text: str) -> str:
    without_store = re.sub(r"\b(?:from|at)\s+.+$", "", text.strip(), flags=re.IGNORECASE)
    without_lead = re.sub(
        r"^(?:i\s+)?(?:want\s+to\s+|would\s+like\s+to\s+|need\s+to\s+)?buy\s+(?:an?\s+)?",
        "",
        without_store.strip(),
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"\s+", " ", without_lead).strip(" .")
    return cleaned or text.strip()


def _size(text: str) -> str | None:
    match = re.search(r"(\d+(?:\.\d+)?)\s*(?:-?\s*)?(inch|inches|\"|in)\b", text, flags=re.IGNORECASE)
    if not match:
        return None
    number = match.group(1)
    if number.endswith(".0"):
        number = number[:-2]
    return f"{number} inches"


def _amount(text: str) -> float | None:
    match = re.search(r"\$\s*([0-9][0-9,]*(?:\.\d{1,2})?)", text)
    if not match:
        return None
    return float(match.group(1).replace(",", ""))


def parse_purchase_prompt(prompt: str) -> dict[str, Any]:
    text = " ".join(prompt.split())
    notes: list[str] = []
    lowered = text.lower()
    if re.search(r"\b(used|refurbished|pre-owned|preowned)\b", lowered):
        notes.append(
            "The wording says this item is used or refurbished. "
            "These guides exclude used or pre-owned items from purchase protection."
        )
    if re.search(r"\b(final sale|as-is|as is)\b", lowered):
        notes.append("The wording says final sale or as-is. Return protection excludes items sold that way.")
    if PERISHABLE_RE.search(lowered):
        notes.append(
            "The wording names food or groceries. Return protection guides exclude perishable or consumable items."
        )
    return {
        "item": _item(text),
        "merchant": _merchant(text),
        "category": _category(text),
        "size": _size(text),
        "amount": _amount(text),
        "notes": notes,
    }


def query_kind(prompt: str, parsed: dict[str, Any] | None = None) -> str:
    """Classify the text as a purchase, a benefit question, or unrelated."""
    text = " ".join(prompt.split())
    if not text:
        return "unrelated"
    parsed = parsed or parse_purchase_prompt(text)
    if BENEFIT_QUESTION_RE.search(text):
        return "benefit_question"
    if parsed.get("category"):
        return "purchase"
    if PURCHASE_RE.search(text):
        item = (parsed.get("item") or "").strip().lower()
        if item in VAGUE_ITEMS or item in {"buy", "purchase"}:
            return "vague_purchase"
        return "purchase"
    return "unrelated"


def _quote(text: str) -> str:
    flat = re.sub(r"\s+", " ", text).strip()
    if len(flat) <= QUOTE_CHARS:
        return flat
    cut = flat[:QUOTE_CHARS].rsplit(" ", 1)[0]
    return cut + "..."


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _public(hit: dict[str, Any], benefit_type: str | None = None, quote: str | None = None) -> dict[str, Any]:
    return {
        "issuer": hit["issuer"],
        "card_name": hit["card_name"],
        "benefit_type": benefit_type or hit["benefit_type"],
        "document_title": hit["document_title"],
        "page": hit["page"],
        "source_url": hit["source_url"],
        "filename": hit["filename"],
        "score": hit.get("score", 0.0),
        "quote": quote if quote is not None else _quote(hit["text"]),
        "facts": hit.get("facts") or [],
    }


def _hit_key(hit: dict[str, Any]) -> tuple[str, int, str]:
    return (hit["filename"], hit["page"], hit["benefit_type"])


def _toc_like(text: str, match: re.Match[str]) -> bool:
    after = text[match.end() : match.end() + 16]
    return bool(re.match(r"\s*\.{2,}", after) or re.match(r"\s+\d{1,2}(?:\s*[-–]\s*\d{1,2})?\b", after))


def _heading_start(text: str) -> str | None:
    """Return the benefit a page opens, ignoring table-of-contents lines."""
    flat = _flat(text)
    if "table of contents" in flat.lower():
        return None
    best: tuple[int, str] | None = None
    for name, pattern in HEADING_PATTERNS:
        for match in pattern.finditer(text):
            if _toc_like(text, match):
                continue
            after = text[match.end() : match.end() + 70].lower()
            near_start = match.start() < 120
            policy_follows = bool(
                re.search(
                    r"this benefit|offers you|may be able|have you|feel more|coverage|provides",
                    after,
                )
            )
            cover_line = "benefits" in after[:24]
            if cover_line and not policy_follows:
                continue
            if near_start or policy_follows:
                if best is None or match.start() < best[0]:
                    best = (match.start(), name)
                break
    return None if best is None else best[1]


def _is_boundary(text: str) -> bool:
    flat = _flat(text)
    if DEFINITIONS_RE.search(flat):
        return True
    match = BOUNDARY_RE.search(flat)
    if match and match.start() < 140:
        return True
    lowered = flat.lower()
    return "travel accident" in lowered[:160] or "assistance responses" in lowered[:180]


def _policy_strength(text: str) -> int:
    lower = text.lower()
    score = 0
    for phrase in (
        "this benefit",
        "covered event",
        "reimburs",
        "theft",
        "damage",
        "return",
        "delay",
        "eligible",
    ):
        if phrase in lower:
            score += 1
    if re.search(r"\d+\s*\)?\s*days|\d+\s*\)?\s*hours|\$\s*\d|[0-9,]+\s*dollars", lower):
        score += 4
    if re.search(r"\d+\s*days", lower) and re.search(r"\$\s*\d|[0-9,]+\s*dollars", lower):
        score += 3
    if lower.startswith("plan documents") or "table of contents" in lower or len(lower) < 40:
        score -= 5
    return score


def _section_facts(text: str) -> list[str]:
    """Keep short sentences from the guide that state a window, limit, or exclusion."""
    flat = _flat(text)
    sentences = re.split(r"(?<=[.!?])\s+", flat)
    facts: list[str] = []
    seen: set[str] = set()
    for sentence in sentences:
        lowered = sentence.lower()
        useful = bool(
            re.search(r"\d+\s*\)?\s*days|\d+\s*\)?\s*hours|\$\s*[\d,]+|[0-9,]+\s*dollars", lowered)
            or "not covered" in lowered
            or "does not" in lowered
            or "exclud" in lowered
        )
        if not useful or len(sentence) < 25:
            continue
        if "table of contents" in lowered or re.search(r"coverage\s+\d{2}\b", lowered):
            continue
        if "auto rental coverage" in lowered and "purchase protection" in lowered:
            continue
        clipped = sentence if len(sentence) <= 240 else sentence[:237].rsplit(" ", 1)[0] + "..."
        if clipped in seen:
            continue
        seen.add(clipped)
        facts.append(clipped)
        if len(facts) >= 4:
            break
    return facts


def _sections_for(retriever: Any) -> dict[tuple[str, str, str], list[dict[str, Any]]]:
    cached = getattr(retriever, "_benefit_sections", None)
    if cached is not None:
        return cached

    grouped: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for chunk in retriever.chunks:
        grouped.setdefault((chunk["filename"], chunk["card_name"]), []).append(chunk)

    sections: dict[tuple[str, str, str], list[dict[str, Any]]] = {}
    for (filename, card_name), chunks in grouped.items():
        dedicated = any(marker in filename for marker in DEDICATED_GUIDE_MARKERS)
        labeled = {chunk["benefit_type"] for chunk in chunks if chunk["benefit_type"] in SECTION_NAMES}
        if dedicated and len(labeled) == 1:
            only = next(iter(labeled))
            sections[(filename, card_name, only)] = list(chunks)
            continue

        current: str | None = None
        start_page: int | None = None
        for chunk in chunks:
            started = chunk["benefit_type"] if chunk["benefit_type"] in SECTION_NAMES else None
            if started is None:
                started = _heading_start(chunk["text"])
            if started:
                current = started
                start_page = int(chunk["page"])
            elif current and (
                _is_boundary(chunk["text"])
                or (start_page is not None and int(chunk["page"]) > start_page + 3)
            ):
                current = None
                start_page = None
            if current:
                sections.setdefault((filename, card_name, current), []).append(chunk)

    retriever._benefit_sections = sections
    return sections


def _matching_sections(
    retriever: Any,
    benefit_type: str,
    issuer: str | None,
    card_name: str | None,
) -> list[tuple[tuple[str, str, str], list[dict[str, Any]]]]:
    matched = []
    for key, chunks in _sections_for(retriever).items():
        filename, section_card, section_type = key
        if section_type != benefit_type or not chunks:
            continue
        sample = chunks[0]
        if issuer and sample["issuer"].lower() != issuer.lower():
            continue
        if card_name and sample["card_name"].lower() != card_name.lower():
            continue
        matched.append((key, chunks))
    return matched


def _opening_score(chunk: dict[str, Any]) -> tuple[int, int]:
    text = chunk["text"].lower()
    score = _policy_strength(chunk["text"])
    if chunk["benefit_type"] in SECTION_NAMES:
        score += 6
    if any(
        phrase in text
        for phrase in (
            "this benefit protects",
            "this benefit reimburses",
            "this benefit provides",
            "this benefit extends",
            "protects new retail",
            "offers you",
            "you are covered",
            "life is full of surprises",
            "having a covered trip",
            "return protection offers",
        )
    ):
        score += 8
    if text.lstrip().startswith(("•", "if the item", "filing", "losses caused")):
        score -= 4
    return (score, -int(chunk["page"]))


def _trim_to_heading(text: str, benefit_type: str) -> str:
    patterns = {
        "purchase_protection": r"purchase protection|purchase security|damage\s*(?:and|&)\s*theft",
        "return_protection": r"return protection",
        "trip_delay_insurance": r"trip delay",
        "extended_warranty": r"extended warranty",
        "auto_rental": r"auto rental",
        "baggage_delay": r"baggage delay",
        "lost_luggage": r"lost luggage reimbursement",
    }
    pattern = patterns.get(benefit_type)
    if not pattern:
        return text
    match = re.search(pattern, text, flags=re.IGNORECASE)
    if match and match.start() <= 80:
        text = text[match.start() :]
    lower = text.lower()
    starts = [
        lower.find(marker)
        for marker in (
            "sometimes your favorite",
            "this benefit protects",
            "this benefit reimburses",
            "this benefit provides",
            "this benefit extends",
            "purchase security protects",
            "you are covered",
            "return protection offers",
            "trip delay reimbursement",
            "coverage is provided",
        )
        if 0 <= lower.find(marker) <= 900
    ]
    if starts and min(starts) > 0:
        text = text[min(starts) :]
    return text


def _section_quote(
    chunks: list[dict[str, Any]],
    benefit_type: str,
) -> tuple[dict[str, Any], str, list[str]]:
    ranked = sorted(chunks, key=_opening_score, reverse=True)
    primary = ranked[0]
    parts = [_flat(_trim_to_heading(primary["text"], benefit_type))]
    for chunk in chunks:
        if chunk is primary or int(chunk["page"]) <= int(primary["page"]):
            continue
        if int(chunk["page"]) > int(primary["page"]) + 2:
            continue
        extra = _flat(_trim_to_heading(chunk["text"], benefit_type))
        if _policy_strength(extra) < 2:
            continue
        parts.append(f"Continued on page {chunk['page']}: {extra}")
        if len(parts) >= 3:
            break
    combined = " ".join(parts)
    fact_source = " ".join(_flat(_trim_to_heading(chunk["text"], benefit_type)) for chunk in chunks)
    facts = _section_facts(fact_source)
    return primary, _quote(combined), facts, fact_source


MONEY_PER_RE = re.compile(
    r"\$\s?([\d,]+(?:\.\d{2})?)\s*\)?,?\s*(?:per|for each)\s+([^.;•■$]{0,60})",
    flags=re.IGNORECASE,
)
DAYS_RE = re.compile(r"(\d+)\s*\)?\s*days", flags=re.IGNORECASE)
HOURS_RE = re.compile(r"(\d+)\s*\)?\s*hours", flags=re.IGNORECASE)
PART_PAYMENT_RE = re.compile(r"all or a portion|either a portion|a portion or the entire|at least in part", re.IGNORECASE)
FULL_PAYMENT_RE = re.compile(r"entire cost|charged entirely|paid entirely|entirely with|full amount", re.IGNORECASE)


def _money(value: str) -> str:
    amount = float(value.replace(",", ""))
    return f"${amount:,.0f}" if amount == int(amount) else f"${amount:,.2f}"


def _limits(text: str) -> tuple[str | None, str | None]:
    """Return the per-item (or per-trip) cap and the yearly or account cap stated in the text."""
    per_item: str | None = None
    overall: str | None = None
    for match in MONEY_PER_RE.finditer(text):
        label = re.sub(r"[^a-z0-9]", "", match.group(2).lower())
        before = re.sub(r"[^a-z0-9]", "", text[max(0, match.start() - 50) : match.start()].lower())
        amount = _money(match.group(1))
        if per_item is None and label.startswith(
            ("item", "claim", "incident", "coveredpurchase", "eligibleitem", "purchasedticket", "ticket", "coveredtrip", "trip", "coveredtraveler")
        ):
            if label.startswith(("coveredtrip", "trip")):
                unit = "per trip"
            elif label.startswith(("purchasedticket", "ticket")):
                unit = "per ticket"
            elif label.startswith("coveredtraveler"):
                unit = "per traveler"
            elif label.startswith("claim"):
                unit = "per claim"
            else:
                unit = "per item"
            per_item = f"{amount} {unit}"
            continue
        yearly = "year" in label or "annual" in before or "12" in label or "twelve" in label
        account = any(word in label for word in ("account", "cardholder", "cardmember", "eligiblecard"))
        if overall is None and (yearly or account):
            overall = f"{amount} {'per year' if yearly else 'per account'}"
    return per_item, overall


def _window_days(text: str) -> str | None:
    for match in DAYS_RE.finditer(text):
        after = text[match.end() : match.end() + 90].lower()
        if "purchase" in after or "delivery" in after:
            days = match.group(1)
            york = re.search(r"(\d+)\s*\)?\s*days for new york", after)
            if york:
                return f"{days} days ({york.group(1)} in New York)"
            return f"{days} days"
    return None


def _payment_rule(text: str) -> str | None:
    part = PART_PAYMENT_RE.search(text)
    full = FULL_PAYMENT_RE.search(text)
    if part and (not full or part.start() < full.start()):
        return "Paying part with the card is enough"
    if full:
        return "Pay the full price with the card"
    return None


def summarize_section(text: str, benefit_type: str) -> list[str]:
    """Short facts read from the guide text: time window, dollar caps, and payment rule."""
    points: list[str] = []
    per_item, overall = _limits(text)
    if benefit_type == "trip_delay_insurance":
        hours = HOURS_RE.search(text)
        if hours:
            points.append(f"Delay of {hours.group(1)}+ hours")
    else:
        window = _window_days(text)
        if window:
            points.append(window)
    if per_item:
        points.append(f"up to {per_item}")
    if overall:
        points.append(f"{overall} max")
    payment = _payment_rule(text)
    if payment:
        points.append(payment)
    return points


def _section_hits(
    retriever: Any,
    benefit_type: str,
    issuer: str | None,
    card_name: str | None,
    limit: int,
) -> list[dict[str, Any]]:
    hits: list[dict[str, Any]] = []
    for _key, chunks in _matching_sections(retriever, benefit_type, issuer, card_name):
        primary, quote, facts, section_text = _section_quote(chunks, benefit_type)
        strength = _policy_strength(primary["text"])
        if strength < 1 and not facts:
            continue
        public = _public(primary, benefit_type=benefit_type, quote=quote)
        public["score"] = round(0.2 + (strength / 20), 4)
        public["facts"] = facts
        public["summary"] = summarize_section(section_text, benefit_type)
        hits.append(public)
    hits.sort(key=lambda hit: (hit["score"], hit["issuer"], hit["card_name"]), reverse=True)
    if card_name:
        return hits[: max(limit, 1)]
    return hits[:limit]


def _search(
    retriever: Any,
    query: str,
    issuer: str | None,
    card_name: str | None,
    benefit_type: str | None,
    limit: int,
) -> list[dict[str, Any]]:
    hits = retriever.search(query, top_k=SEARCH_DEPTH, issuer=issuer, benefit_type=benefit_type)
    kept: list[dict[str, Any]] = []
    for hit in hits:
        if hit["score"] < SCORE_FLOOR:
            continue
        if card_name and hit["card_name"].lower() != card_name.lower():
            continue
        kept.append(_public(hit))
        if len(kept) >= limit:
            break
    return kept


NEXT_PURCHASE_PAGE_RE = re.compile(
    r"next purchase|later purchase|statement credit|"
    r"percent off|%\s*off|discount on (?:your |a |the )?(?:next |later )?purchase",
    flags=re.IGNORECASE,
)


def _card_chunks(
    retriever: Any,
    issuer: str | None,
    card_name: str | None,
) -> list[dict[str, Any]]:
    matched = []
    for chunk in retriever.chunks:
        if issuer and chunk["issuer"].lower() != issuer.lower():
            continue
        if card_name and chunk["card_name"].lower() != card_name.lower():
            continue
        matched.append(chunk)
    return matched


def _contents_chunk(chunks: list[dict[str, Any]]) -> dict[str, Any] | None:
    for chunk in chunks:
        text = chunk["text"].lower()
        if "table of contents" in text:
            return chunk
        if "shopping benefits" in text:
            return chunk
        if "purchase protection" in text and re.search(r"purchase protection\s+\d", text):
            return chunk
        if "contents" in text and "benefit" in text:
            return chunk
    return chunks[0] if chunks else None


def _guide_lists_return_protection(chunks: list[dict[str, Any]]) -> bool:
    return any(re.search(r"return protection", chunk["text"], flags=re.IGNORECASE) for chunk in chunks)


def _context_hit(
    chunk: dict[str, Any],
    benefit_type: str,
    facts: list[str],
    score: float = 0.1,
) -> dict[str, Any]:
    public = _public(chunk, benefit_type=benefit_type, quote=_quote(chunk["text"]))
    public["score"] = score
    public["facts"] = facts
    public["states_benefit"] = False
    return public


def _return_context(
    retriever: Any,
    issuer: str | None,
    card_name: str | None,
    returns: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """When a card guide has no return-protection page, cite the benefit list it does print."""
    if returns:
        return []
    grouped: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for chunk in _card_chunks(retriever, issuer, card_name):
        grouped.setdefault((chunk["issuer"], chunk["card_name"]), []).append(chunk)
    notes: list[dict[str, Any]] = []
    for (_issuer, _card), chunks in grouped.items():
        if any(hit["issuer"] == _issuer and hit["card_name"] == _card for hit in returns):
            continue
        if _guide_lists_return_protection(chunks):
            continue
        contents = _contents_chunk(chunks)
        if contents is None:
            continue
        notes.append(
            _context_hit(
                contents,
                "return_protection",
                [
                    f"{contents['issuer']} {contents['card_name']}: the uploaded guide lists the benefits on this page, "
                    "and that list does not include return protection."
                ],
            )
        )
    return notes


def _next_purchase_offer(
    retriever: Any,
    prompt: str,
    parsed: dict[str, Any],
    issuer: str | None,
    card_name: str | None,
) -> list[dict[str, Any]]:
    """Keep a page only when its own text states a later-purchase discount."""
    offers: list[dict[str, Any]] = []
    seen: set[tuple[str, int]] = set()
    for chunk in _card_chunks(retriever, issuer, card_name):
        if not NEXT_PURCHASE_PAGE_RE.search(chunk["text"]):
            continue
        if not OFFER_RE.search(chunk["text"]):
            continue
        marker = (chunk["filename"], int(chunk["page"]))
        if marker in seen:
            continue
        seen.add(marker)
        public = _public(chunk, quote=_quote(chunk["text"]))
        public["score"] = 0.4
        public["facts"] = _section_facts(chunk["text"])
        public["states_benefit"] = True
        offer_sentence = next(
            (fact for fact in public["facts"] if OFFER_RE.search(fact)),
            _quote(chunk["text"])[:120],
        )
        public["summary"] = [offer_sentence if len(offer_sentence) <= 120 else offer_sentence[:117] + "..."]
        offers.append(public)
    offers.sort(key=lambda hit: (hit["issuer"], hit["card_name"], hit["page"]))
    return offers


def _next_purchase_context(
    retriever: Any,
    issuer: str | None,
    card_name: str | None,
    offers: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Cite the guide page that describes a purchase when no later discount is stated."""
    covered = {(hit["issuer"], hit["card_name"]) for hit in offers}
    grouped: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for chunk in _card_chunks(retriever, issuer, card_name):
        grouped.setdefault((chunk["issuer"], chunk["card_name"]), []).append(chunk)
    notes: list[dict[str, Any]] = []
    for key, chunks in grouped.items():
        if key in covered:
            continue
        quoted = _section_hits(retriever, "purchase_protection", key[0], key[1], 1)
        if quoted:
            hit = dict(quoted[0])
            hit["benefit_type"] = "next_purchase"
            hit["states_benefit"] = False
            hit["facts"] = [
                f"{hit['issuer']} {hit['card_name']}: this guide page describes the purchase benefit, "
                "and it does not state a discount, statement credit, or percent off on the next purchase."
            ] + list(hit.get("facts") or [])[:2]
            notes.append(hit)
            continue
        source = _contents_chunk(chunks)
        if source is None:
            continue
        notes.append(
            _context_hit(
                source,
                "next_purchase",
                [
                    f"{source['issuer']} {source['card_name']}: this guide page describes the card benefits, "
                    "and it does not state a discount, statement credit, or percent off on the next purchase."
                ],
            )
        )
    return notes


def _empty_result(parsed: dict[str, Any], message: str, relevant: bool = False) -> dict[str, Any]:
    return {
        "parsed": parsed,
        "relevant": relevant,
        "message": message,
        "purchase_protection": [],
        "return_protection": [],
        "return_protection_context": [],
        "next_purchase_offer": [],
        "next_purchase_context": [],
        "other_pages": [],
        "trip_delay": [],
    }


def _asked_benefits(prompt: str) -> set[str]:
    lowered = prompt.lower()
    asked: set[str] = set()
    if re.search(r"purchase protection|purchase security", lowered):
        asked.add("purchase_protection")
    if re.search(r"return protection|return policy", lowered):
        asked.add("return_protection")
    if "trip delay" in lowered:
        asked.add("trip_delay_insurance")
    if "warranty" in lowered:
        asked.add("extended_warranty")
    if re.search(r"rental car|auto rental", lowered):
        asked.add("auto_rental")
    if re.search(r"baggage|luggage", lowered):
        asked.add("baggage_delay")
    return asked


def lookup_purchase(
    prompt: str,
    retriever: Any,
    issuer: str | None = None,
    card_name: str | None = None,
    category: str | None = None,
) -> dict[str, Any]:
    """Search the uploaded guides for this purchase. Numbers stay inside the quotes."""
    logger.info(
        "RAG lookup_purchase: prompt=%r issuer=%s card_name=%s category=%s",
        prompt[:160],
        issuer,
        card_name,
        category,
    )
    parsed = parse_purchase_prompt(prompt)
    if category in CATEGORY_TERMS:
        parsed = {**parsed, "category": category}
    kind = query_kind(prompt, parsed)
    if kind == "unrelated":
        logger.info("RAG lookup_purchase: skipped, not a purchase")
        return _empty_result(
            parsed,
            "This does not describe a purchase or a card benefit, so no policy page was used. "
            "Name an item to buy, such as a television, a jacket, or a flight.",
        )
    if kind == "vague_purchase":
        parsed["notes"] = list(parsed["notes"]) + [
            "Name the item more specifically, such as a television, a jacket, or a flight, "
            "before treating a guide page as the rule for this purchase."
        ]

    limit = 3 if card_name else 4
    purchase: list[dict[str, Any]] = []
    returns: list[dict[str, Any]] = []
    trip: list[dict[str, Any]] = []
    other: list[dict[str, Any]] = []
    category = parsed["category"]
    asked = _asked_benefits(prompt) if kind == "benefit_question" else set()

    goods = category != "common_carrier_travel"
    if kind == "benefit_question":
        if "purchase_protection" in asked or not asked:
            purchase = _section_hits(retriever, "purchase_protection", issuer, card_name, limit)
        if "return_protection" in asked:
            returns = _section_hits(retriever, "return_protection", issuer, card_name, limit)
        if "trip_delay_insurance" in asked:
            trip = _section_hits(retriever, "trip_delay_insurance", issuer, card_name, limit)
        for benefit_type in ("extended_warranty", "auto_rental", "baggage_delay", "lost_luggage"):
            if benefit_type in asked or (benefit_type == "lost_luggage" and "baggage_delay" in asked):
                other.extend(_section_hits(retriever, benefit_type, issuer, card_name, 2))
    elif category == "common_carrier_travel":
        trip = _section_hits(retriever, "trip_delay_insurance", issuer, card_name, limit)
        other.extend(trip)
    elif goods:
        purchase = _section_hits(retriever, "purchase_protection", issuer, card_name, limit)
        returns = _section_hits(retriever, "return_protection", issuer, card_name, limit)
        if category in {None, "electronics", "appliances"} or any(
            re.search(pattern, prompt, flags=re.IGNORECASE) for pattern, _name in TOPIC_QUERIES
        ):
            other.extend(_section_hits(retriever, "extended_warranty", issuer, card_name, 2 if card_name else 3))
        for pattern, benefit_type in TOPIC_QUERIES:
            if benefit_type == "trip_delay_insurance":
                continue
            if re.search(pattern, prompt, flags=re.IGNORECASE):
                other.extend(_section_hits(retriever, benefit_type, issuer, card_name, 2))

    if category is None and kind == "purchase":
        parsed["notes"] = list(parsed["notes"]) + [
            "The item type was not recognized. The pages below are the card's written rules, "
            "not a decision that this item is covered."
        ]

    offers = [] if kind == "benefit_question" else _next_purchase_offer(retriever, prompt, parsed, issuer, card_name)
    return_context = _return_context(retriever, issuer, card_name, returns)
    if kind == "benefit_question" and "return_protection" not in asked:
        return_context = []
    if kind == "common_carrier_travel" or category == "common_carrier_travel":
        return_context = []
    next_context = [] if kind == "benefit_question" else _next_purchase_context(
        retriever, issuer, card_name, offers
    )
    return {
        "parsed": parsed,
        "relevant": True,
        "message": "",
        "purchase_protection": purchase,
        "return_protection": returns,
        "return_protection_context": return_context,
        "next_purchase_offer": offers,
        "next_purchase_context": next_context,
        "other_pages": other[:4],
        "trip_delay": trip,
    }


def guide_benefit_pages(
    retriever: Any,
    issuer: str,
    card_name: str,
    benefit_type: str,
) -> list[dict[str, Any]]:
    """Return the guide pages for one card benefit, quoted from the uploaded PDF text."""
    return _section_hits(retriever, benefit_type, issuer, card_name, 3)
