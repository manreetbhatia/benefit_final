"""Rank the cards a person already holds for a purchase they have not made yet.

The numbers come from benefits_data.json. A later-purchase discount counts
only when a guide page states one. The rank does not invent a percent off,
and it does not treat an amount above a cap as an automatic no.
"""

from __future__ import annotations

from typing import Any

from eligibility.purchase_lookup import lookup_purchase, parse_purchase_prompt, query_kind


PURCHASE_WINDOW_POINTS = 40
PURCHASE_WINDOW_DAYS = 120
PURCHASE_COVERAGE_POINTS = 40
PURCHASE_CAP_CEILING = 10000
PURCHASE_FILING_POINTS = 5

RETURN_WINDOW_POINTS = 15
RETURN_WINDOW_DAYS = 90
RETURN_COVERAGE_POINTS = 20
RETURN_CAP_CEILING = 500
RETURN_FILING_POINTS = 3
RETURN_FULL_PAYMENT_PENALTY = 2

TRIP_SOONEST_HOURS = 6
TRIP_THRESHOLD_POINTS = 40
TRIP_COVERAGE_POINTS = 30
TRIP_CAP_CEILING = 500
TRIP_FILING_POINTS = 5
TRIP_FULL_PAYMENT_PENALTY = 3

FILING_DAYS = 90
OFFER_POINTS = 10

USED_EXCLUSION = "used_or_pre_owned_items"
FINAL_SALE_EXCLUSION = "items_sold_as_is_or_final_sale"


def money(value: float) -> str:
    if abs(value - round(value)) < 0.001:
        return f"${value:,.0f}"
    return f"${value:,.2f}"


def _card_name(issuer: str, card_name: str) -> str:
    return f"{issuer} {card_name}"


def _join_names(rows: list[dict[str, Any]]) -> str:
    labels = [_card_name(row["issuer"], row["card_name"]) for row in rows]
    if not labels:
        return ""
    if len(labels) == 1:
        return labels[0]
    if len(labels) == 2:
        return f"{labels[0]} and {labels[1]}"
    return ", ".join(labels[:-1]) + ", and " + labels[-1]


def _find(
    benefits: list[dict[str, Any]],
    issuer: str,
    card_name: str,
    benefit_type: str,
) -> dict[str, Any] | None:
    for benefit in benefits:
        if (
            benefit["issuer"] == issuer
            and benefit["card_name"] == card_name
            and benefit["benefit_type"] == benefit_type
        ):
            return benefit
    return None


def _coverage_fraction(cap: float, amount: float | None, ceiling: float) -> float:
    if amount is None or amount <= 0:
        return min(cap, ceiling) / ceiling
    return min(cap, amount) / amount


def _filing_points(benefit: dict[str, Any], weight: float) -> float:
    deadline = benefit.get("claim_filing_deadline_days") or 0
    return (min(deadline, FILING_DAYS) / FILING_DAYS) * weight


def _blank(status: str) -> dict[str, Any]:
    return {
        "status": status,
        "window_days": None,
        "delay_hours": None,
        "cap": None,
        "annual": None,
        "filing_days": None,
        "payment": None,
        "covers_full_price": None,
        "coverage_fraction": 0.0,
        "points": 0.0,
        "source_title": None,
        "source_url": None,
        "quote": None,
    }


def _describe_purchase(view: dict[str, Any], amount: float | None) -> str:
    status = view["status"]
    if status == "not_offered":
        return "Purchase protection: this card does not offer it."
    if status == "category_not_covered":
        return "Purchase protection: this category is not covered."
    if status == "excluded":
        return "Purchase protection: used or refurbished items are excluded."
    annual = view["annual"]
    yearly = money(annual) + " per year" if annual else "no yearly cap stated"
    sentence = (
        f"Purchase protection: {view['window_days']} days, "
        f"up to {money(view['cap'])} per item, {yearly}."
    )
    if amount and view["covers_full_price"]:
        sentence += f" That covers the full {money(amount)} price."
    elif amount:
        sentence += f" That is below the {money(amount)} price, so a claim would be partial."
    if view["payment"] == "full_amount_on_card":
        sentence += " The full purchase must be charged to the card."
    return sentence


def _describe_return(view: dict[str, Any], amount: float | None) -> str:
    status = view["status"]
    if status == "not_offered":
        return "Return protection: this card does not offer it."
    if status == "category_not_covered":
        return "Return protection: this category is not covered."
    if status == "excluded":
        return "Return protection: final-sale and as-is items are excluded."
    annual = view["annual"]
    yearly = money(annual) + " per year" if annual else "no yearly cap stated"
    sentence = (
        f"Return protection: {view['window_days']} days, "
        f"up to {money(view['cap'])} per item, {yearly}."
    )
    if amount and view["covers_full_price"]:
        sentence += f" That covers the full {money(amount)} price."
    elif amount:
        sentence += f" That is below the {money(amount)} price, so a reimbursement would be partial."
    if view["payment"] == "full_amount_on_card":
        sentence += " The full purchase must be charged to the card."
    return sentence


def _describe_trip(view: dict[str, Any]) -> str:
    status = view["status"]
    if status == "not_offered":
        return "Trip delay: this card does not offer it."
    if status != "applies":
        return "Trip delay: this fare is not covered."
    sentence = (
        f"Trip delay: reimbursement starts at {view['delay_hours']} hours, "
        f"up to {money(view['cap'])} per trip."
    )
    if view["payment"] == "full_amount_on_card":
        sentence += " The full fare must be charged to the card."
    else:
        sentence += " Part of the fare on the card is enough."
    return sentence


def _score_purchase(
    benefit: dict[str, Any] | None,
    category: str | None,
    amount: float | None,
    used_item: bool,
) -> dict[str, Any]:
    if benefit is None:
        return _blank("not_offered")
    if category not in benefit["eligible_categories"]:
        view = _blank("category_not_covered")
    elif used_item and USED_EXCLUSION in benefit.get("exclusions", []):
        view = _blank("excluded")
    else:
        cap = float(benefit["max_coverage_amount"])
        fraction = _coverage_fraction(cap, amount, PURCHASE_CAP_CEILING)
        window = int(benefit["coverage_window_days"])
        points = (
            (min(window, PURCHASE_WINDOW_DAYS) / PURCHASE_WINDOW_DAYS) * PURCHASE_WINDOW_POINTS
            + fraction * PURCHASE_COVERAGE_POINTS
            + _filing_points(benefit, PURCHASE_FILING_POINTS)
        )
        view = _blank("applies")
        view.update(
            {
                "window_days": window,
                "cap": cap,
                "annual": benefit.get("max_annual_amount"),
                "filing_days": benefit.get("claim_filing_deadline_days"),
                "payment": benefit.get("payment_requirement"),
                "covers_full_price": amount is None or cap + 1e-6 >= amount,
                "coverage_fraction": fraction,
                "points": points,
            }
        )
    source = (benefit or {}).get("source") or {}
    view["source_title"] = source.get("document_title")
    view["source_url"] = source.get("url")
    return view


def _score_return(
    benefit: dict[str, Any] | None,
    category: str | None,
    amount: float | None,
    final_sale: bool,
) -> dict[str, Any]:
    if benefit is None:
        return _blank("not_offered")
    if category not in benefit["eligible_categories"]:
        view = _blank("category_not_covered")
    elif final_sale and FINAL_SALE_EXCLUSION in benefit.get("exclusions", []):
        view = _blank("excluded")
    else:
        cap = float(benefit["max_coverage_amount"])
        fraction = _coverage_fraction(cap, amount, RETURN_CAP_CEILING)
        window = int(benefit["coverage_window_days"])
        points = (
            (min(window, RETURN_WINDOW_DAYS) / RETURN_WINDOW_DAYS) * RETURN_WINDOW_POINTS
            + fraction * RETURN_COVERAGE_POINTS
            + _filing_points(benefit, RETURN_FILING_POINTS)
        )
        if benefit.get("payment_requirement") == "full_amount_on_card":
            points -= RETURN_FULL_PAYMENT_PENALTY
        view = _blank("applies")
        view.update(
            {
                "window_days": window,
                "cap": cap,
                "annual": benefit.get("max_annual_amount"),
                "filing_days": benefit.get("claim_filing_deadline_days"),
                "payment": benefit.get("payment_requirement"),
                "covers_full_price": amount is None or cap + 1e-6 >= amount,
                "coverage_fraction": fraction,
                "points": points,
            }
        )
    source = benefit.get("source") or {}
    view["source_title"] = source.get("document_title")
    view["source_url"] = source.get("url")
    return view


def _score_trip(
    benefit: dict[str, Any] | None,
    amount: float | None,
) -> dict[str, Any]:
    if benefit is None:
        return _blank("not_offered")
    cap = float(benefit["max_coverage_amount"])
    threshold = int(benefit["delay_threshold_hours"])
    fraction = _coverage_fraction(cap, amount, TRIP_CAP_CEILING)
    points = (
        (TRIP_SOONEST_HOURS / threshold) * TRIP_THRESHOLD_POINTS
        + fraction * TRIP_COVERAGE_POINTS
        + _filing_points(benefit, TRIP_FILING_POINTS)
    )
    if benefit.get("payment_requirement") == "full_amount_on_card":
        points -= TRIP_FULL_PAYMENT_PENALTY
    view = _blank("applies")
    view.update(
        {
            "delay_hours": threshold,
            "cap": cap,
            "annual": benefit.get("max_annual_amount"),
            "filing_days": benefit.get("claim_filing_deadline_days"),
            "payment": benefit.get("payment_requirement"),
            "covers_full_price": amount is None or cap + 1e-6 >= amount,
            "coverage_fraction": fraction,
            "points": points,
        }
    )
    source = benefit.get("source") or {}
    view["source_title"] = source.get("document_title")
    view["source_url"] = source.get("url")
    return view


def _written_rule(benefit: dict[str, Any] | None, label: str) -> str:
    if benefit is None:
        return f"{label}: this card does not offer it."
    if benefit["benefit_type"] == "trip_delay_insurance":
        return (
            f"{label}: starts at {benefit['delay_threshold_hours']} hours, "
            f"up to {money(float(benefit['max_coverage_amount']))} per trip."
        )
    annual = benefit.get("max_annual_amount")
    yearly = money(float(annual)) + " per year" if annual else "no yearly cap stated"
    return (
        f"{label}: {benefit['coverage_window_days']} days, "
        f"up to {money(float(benefit['max_coverage_amount']))} per item, {yearly}."
    )


def _attach_quotes(view: dict[str, Any], hit: dict[str, Any] | None) -> None:
    if hit:
        view["quote"] = hit


def _first(hits: list[dict[str, Any]], benefit_type: str | None = None) -> dict[str, Any] | None:
    for hit in hits:
        if benefit_type is None or hit["benefit_type"] == benefit_type:
            return hit
    return None


def _offer_line(offers: list[dict[str, Any]]) -> str:
    if offers:
        return "Later purchase: the guide states a discount or statement credit."
    return "Later purchase: no uploaded page states a discount."


def _sort_key(row: dict[str, Any]) -> tuple[Any, ...]:
    purchase = row["purchase_protection"]
    secondary = row["secondary"]
    return (
        -row["score"],
        -(purchase.get("coverage_fraction") or 0),
        -(secondary.get("coverage_fraction") or 0),
        -(purchase.get("window_days") or 0),
        row["issuer"],
        row["card_name"],
    )


def _because(
    winner: dict[str, Any],
    others: list[dict[str, Any]],
    amount: float | None,
    focus: str,
    any_offer: bool,
) -> list[str]:
    lines: list[str] = []
    purchase = winner["purchase_protection"]
    secondary = winner["secondary"]

    if focus == "trip":
        lines.append(
            "This is a common-carrier fare, so the ranking uses trip-delay insurance "
            "rather than purchase or return protection."
        )
        if secondary["status"] == "applies":
            slower = [
                row
                for row in others
                if row["secondary"]["status"] == "applies"
                and (row["secondary"].get("delay_hours") or 0) > secondary["delay_hours"]
            ]
            if slower:
                lines.append(
                    f"Reimbursement starts at {secondary['delay_hours']} hours, "
                    f"sooner than {_join_names(slower)}."
                )
            full_fare = [
                row
                for row in others
                if row["secondary"]["status"] == "applies"
                and row["secondary"].get("payment") == "full_amount_on_card"
                and secondary.get("payment") != "full_amount_on_card"
            ]
            if full_fare:
                lines.append(
                    f"{_join_names(full_fare)} requires the full fare on the card. This card does not."
                )
    else:
        if purchase["status"] == "excluded":
            lines.append(
                "Purchase protection excludes used or refurbished items, so the ranking uses return protection."
            )
        elif purchase["status"] == "applies" and others:
            applying = [row for row in others if row["purchase_protection"]["status"] == "applies"]
            shorter = [
                row
                for row in applying
                if (row["purchase_protection"].get("window_days") or 0) < (purchase.get("window_days") or 0)
            ]
            if applying and len(shorter) == len(applying):
                lines.append(
                    f"Purchase protection lasts {purchase['window_days']} days, longer than the other cards."
                )
            if amount and purchase.get("covers_full_price"):
                partial = [
                    row
                    for row in applying
                    if not row["purchase_protection"].get("covers_full_price")
                ]
                if partial:
                    lines.append(
                        f"The {money(amount)} price fits under its {money(purchase['cap'])} cap. "
                        f"{_join_names(partial)} would cover only part of a theft or damage claim."
                    )
            elif amount and not purchase.get("covers_full_price"):
                lines.append(
                    f"Its purchase-protection cap of {money(purchase['cap'])} is still below "
                    f"the {money(amount)} price, so a claim would be partial."
                )

        if secondary["status"] == "excluded":
            lines.append("Return protection does not cover a final-sale or as-is item, so it was left out.")
        elif secondary["status"] == "not_offered":
            lines.append("This card does not offer return protection.")
        elif secondary["status"] == "applies":
            missing = [row for row in others if row["secondary"]["status"] == "not_offered"]
            if missing:
                verb = "does" if len(missing) == 1 else "do"
                lines.append(f"{_join_names(missing)} {verb} not offer return protection.")
            if amount and secondary.get("covers_full_price"):
                partial = [
                    row
                    for row in others
                    if row["secondary"]["status"] == "applies"
                    and not row["secondary"].get("covers_full_price")
                ]
                if partial:
                    lines.append(
                        f"Its return cap of {money(secondary['cap'])} covers the full price. "
                        f"{_join_names(partial)} would not."
                    )
            higher = [
                row
                for row in others
                if row["secondary"]["status"] == "applies"
                and (row["secondary"].get("cap") or 0) < (secondary.get("cap") or 0)
            ]
            if higher and not (amount and secondary.get("covers_full_price")):
                lines.append(
                    f"Its return cap of {money(secondary['cap'])} is higher than {_join_names(higher)}."
                )
            full_purchase = [
                row
                for row in others
                if row["secondary"]["status"] == "applies"
                and row["secondary"].get("payment") == "full_amount_on_card"
                and secondary.get("payment") != "full_amount_on_card"
            ]
            if full_purchase:
                lines.append(
                    f"{_join_names(full_purchase)} requires the full purchase on the card "
                    "before return protection applies. This card does not."
                )

    if winner["offers"]:
        lines.append(
            "Its guide states a discount or statement credit on a later purchase, and that counted."
        )
    elif not any_offer:
        lines.append(
            "No uploaded guide for these cards states a discount on a later purchase, so that did not change the rank."
        )
    if not lines:
        lines.append("It has the strongest mix of time covered and amount protected on the written rules.")
    return lines


def _headline(winners: list[dict[str, Any]], only_card: bool) -> tuple[str, str]:
    label = _join_names(winners)
    if len(winners) > 1:
        return "Even match", label
    detail = label
    if only_card:
        detail = f"{label}. It is the only card on this account."
    return "Best card", detail


KNOWN_KINDS = {
    "electronics",
    "appliances",
    "clothing",
    "jewelry",
    "household_goods",
    "common_carrier_travel",
}


def compare_cards(
    prompt: str,
    cards: list[tuple[str, str]],
    benefits: list[dict[str, Any]],
    retriever: Any = None,
    amount: float | None = None,
    kind: str | None = None,
) -> dict[str, Any]:
    """Rank cards for one planned purchase. An empty card list returns no winner."""
    parsed = parse_purchase_prompt(prompt)
    if amount is not None and amount > 0:
        parsed = {**parsed, "amount": float(amount)}
    override = (kind or "").strip()
    if override in KNOWN_KINDS:
        parsed = {**parsed, "category": override}
    if query_kind(prompt, parsed) == "unrelated" and override not in KNOWN_KINDS:
        return {
            "parsed": parsed,
            "amount": parsed["amount"],
            "category": parsed["category"],
            "focus": None,
            "ranked": [],
            "cards": [],
            "winners": [],
            "headline": "Not a purchase",
            "detail": "This text does not describe something to buy, so no card was ranked.",
            "because": ["Name an item to buy, such as a television, a jacket, or a flight."],
        }
    price = parsed["amount"]
    category = parsed["category"]
    used_item = any("used or refurbished" in note.lower() for note in parsed["notes"])
    final_sale = any("final sale" in note.lower() for note in parsed["notes"])
    focus = "trip" if category == "common_carrier_travel" else "goods"
    known = category is not None

    rows: list[dict[str, Any]] = []
    for issuer, card_name in cards:
        lookup = (
            lookup_purchase(
                prompt,
                retriever,
                issuer=issuer,
                card_name=card_name,
                category=parsed.get("category"),
            )
            if retriever is not None
            else {
                "purchase_protection": [],
                "return_protection": [],
                "next_purchase_offer": [],
                "other_pages": [],
            }
        )
        offers = list(lookup["next_purchase_offer"])
        purchase_benefit = _find(benefits, issuer, card_name, "purchase_protection")
        return_benefit = _find(benefits, issuer, card_name, "return_protection")
        trip_benefit = _find(benefits, issuer, card_name, "trip_delay_insurance")
        in_table = any(item is not None for item in (purchase_benefit, return_benefit, trip_benefit))

        if not known or not in_table:
            purchase_view = _blank("unranked")
            secondary = _blank("unranked")
            purchase_view["source_title"] = (purchase_benefit or {}).get("source", {}).get("document_title")
            lines = [
                _written_rule(purchase_benefit, "Purchase protection"),
                _written_rule(return_benefit, "Return protection"),
                _offer_line(offers),
            ]
            if not in_table:
                lines.insert(0, "This card is not in the benefit rule table, so it was not ranked.")
            score = 0.0
        elif focus == "trip":
            purchase_view = _score_purchase(purchase_benefit, category, price, used_item)
            secondary = _score_trip(trip_benefit, price)
            _attach_quotes(secondary, _first(lookup["other_pages"], "trip_delay_insurance"))
            lines = [_describe_trip(secondary), _offer_line(offers)]
            score = secondary["points"] + (OFFER_POINTS if offers else 0)
        else:
            purchase_view = _score_purchase(purchase_benefit, category, price, used_item)
            secondary = _score_return(return_benefit, category, price, final_sale)
            _attach_quotes(purchase_view, _first(lookup["purchase_protection"]))
            _attach_quotes(secondary, _first(lookup["return_protection"]))
            lines = [
                _describe_purchase(purchase_view, price),
                _describe_return(secondary, price),
                _offer_line(offers),
            ]
            score = purchase_view["points"] + secondary["points"] + (OFFER_POINTS if offers else 0)

        rows.append(
            {
                "issuer": issuer,
                "card_name": card_name,
                "label": _card_name(issuer, card_name),
                "in_table": in_table,
                "score": round(score, 4),
                "purchase_protection": purchase_view,
                "secondary": secondary,
                "secondary_kind": "trip_delay_insurance" if focus == "trip" and known else "return_protection",
                "offers": offers,
                "lines": lines,
            }
        )

    if known:
        rows.sort(key=_sort_key)
    else:
        rows.sort(key=lambda row: (row["issuer"], row["card_name"]))

    ranked = [row for row in rows if known and row["in_table"]]
    any_offer = any(row["offers"] for row in rows)
    if not known:
        headline, detail = "Need more detail", "Name the kind of item, such as a television, a jacket, or a flight."
        because = [
            "The comparison ranks a card only when the item matches a covered category.",
            "The figures below are each card's written rules. They are not a yes for this purchase.",
        ]
        winners: list[dict[str, Any]] = []
    elif not ranked:
        headline, detail = "Need more detail", "None of the selected cards are in the benefit rule table."
        because = ["Add a card whose purchase, return, or trip-delay rules are stored."]
        winners = []
    else:
        best = ranked[0]["score"]
        winners = [row for row in ranked if abs(row["score"] - best) < 1e-6]
        others = [row for row in ranked if row not in winners]
        headline, detail = _headline(winners, only_card=len(ranked) == 1)
        if len(winners) > 1:
            because = [f"{_join_names(winners)} match on the written rules, so neither is a better choice."]
            because.extend(_because(winners[0], others, price, focus, any_offer))
        else:
            because = _because(winners[0], others, price, focus, any_offer)

    return {
        "parsed": parsed,
        "amount": price,
        "category": category,
        "focus": focus if known else None,
        "ranked": ranked,
        "cards": rows,
        "winners": winners,
        "headline": headline,
        "detail": detail,
        "because": because,
    }
