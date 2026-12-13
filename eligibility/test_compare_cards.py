"""The card comparison must follow the stored rules and must not invent a discount."""

from __future__ import annotations

import unittest
from pathlib import Path

from eligibility.compare_cards import compare_cards
from eligibility.rules import load_benefits
from retriever import PolicyRetriever


ROOT = Path(__file__).resolve().parents[1]
BENEFITS = load_benefits(ROOT / "benefits_data.json")
CARDS = [
    ("Chase", "Sapphire Preferred"),
    ("American Express", "Platinum"),
    ("Citi", "Strata Premier"),
    ("Capital One", "Venture X"),
]


def labels(rows: list[dict]) -> list[str]:
    return [row["label"] for row in rows]


class OfferRetriever:
    """One guide page that states a later-purchase credit, and nothing else."""

    def __init__(self, issuer: str, card_name: str) -> None:
        self.chunks = [
            {
                "issuer": issuer,
                "card_name": card_name,
                "benefit_type": "rewards",
                "document_title": f"{issuer} {card_name} offers",
                "page": 2,
                "source_url": "https://example.com/offers",
                "filename": "offer.pdf",
                "text": "Earn a statement credit on your next purchase at the same merchant.",
            }
        ]

    def search(self, query: str, top_k: int = 5, issuer: str | None = None, benefit_type: str | None = None):
        hits = []
        for chunk in self.chunks:
            if issuer and chunk["issuer"].lower() != issuer.lower():
                continue
            if benefit_type and chunk["benefit_type"] != benefit_type:
                continue
            if benefit_type is None and "statement credit" not in chunk["text"]:
                continue
            hits.append({**chunk, "score": 0.2})
        return hits[:top_k]


class CompareCardsTests(unittest.TestCase):
    def test_modest_electronics_prefers_the_longer_window_and_return_cap(self) -> None:
        result = compare_cards("i want to buy a sony tv from xyz store", CARDS, BENEFITS, amount=200)
        self.assertEqual(labels(result["winners"]), ["Chase Sapphire Preferred"])
        self.assertIn("120 days", " ".join(result["because"]))
        self.assertIn("Citi Strata Premier", " ".join(result["because"]))
        self.assertIn("discount", " ".join(result["because"]).lower())
        citi = next(row for row in result["ranked"] if row["issuer"] == "Citi")
        self.assertEqual(citi["secondary"]["status"], "not_offered")

    def test_expensive_electronics_prefers_the_higher_cap_with_some_return_cover(self) -> None:
        result = compare_cards("i want to buy a sony tv", CARDS, BENEFITS, amount=2000)
        self.assertEqual(labels(result["winners"]), ["Capital One Venture X"])
        chase = next(row for row in result["ranked"] if row["issuer"] == "Chase")
        self.assertFalse(chase["purchase_protection"]["covers_full_price"])
        text = " ".join(result["because"])
        self.assertIn("part of a theft", text)
        self.assertIn("full purchase on the card", text)

    def test_jewelry_ties_the_cards_that_cover_the_full_price(self) -> None:
        result = compare_cards("i want to buy a diamond ring", CARDS, BENEFITS, amount=8000)
        self.assertEqual(result["headline"], "Even match")
        self.assertEqual(
            labels(result["winners"]),
            ["American Express Platinum", "Capital One Venture X"],
        )
        for row in result["ranked"]:
            self.assertNotEqual(row["secondary"]["status"], "applies")

    def test_appliance_return_list_keeps_chase_ahead_when_the_price_fits(self) -> None:
        result = compare_cards("i want to buy a refrigerator", CARDS, BENEFITS, amount=400)
        self.assertEqual(labels(result["winners"]), ["Chase Sapphire Preferred"])
        amex = next(row for row in result["ranked"] if row["issuer"] == "American Express")
        self.assertEqual(amex["secondary"]["status"], "category_not_covered")

    def test_expensive_appliance_follows_the_theft_cap(self) -> None:
        result = compare_cards("i want to buy a refrigerator", CARDS, BENEFITS, amount=4000)
        self.assertEqual(
            labels(result["winners"]),
            ["American Express Platinum", "Capital One Venture X"],
        )

    def test_used_item_drops_purchase_protection_and_ranks_the_return(self) -> None:
        result = compare_cards("i want to buy a used tv", CARDS, BENEFITS, amount=400)
        self.assertEqual(labels(result["winners"]), ["Chase Sapphire Preferred"])
        self.assertEqual(result["ranked"][0]["purchase_protection"]["status"], "excluded")
        self.assertIn("used or refurbished", " ".join(result["because"]))

    def test_final_sale_drops_return_protection(self) -> None:
        result = compare_cards("i want to buy a tv final sale", CARDS, BENEFITS, amount=200)
        self.assertEqual(labels(result["winners"]), ["Chase Sapphire Preferred"])
        for row in result["ranked"]:
            if row["secondary"]["status"] != "not_offered":
                self.assertEqual(row["secondary"]["status"], "excluded")

    def test_flight_ranks_trip_delay(self) -> None:
        result = compare_cards("i want to buy a flight from delta", CARDS, BENEFITS)
        self.assertEqual(result["focus"], "trip")
        self.assertEqual(labels(result["winners"]), ["Capital One Venture X"])
        self.assertIn("trip-delay", " ".join(result["because"]))
        chase = next(row for row in result["ranked"] if row["issuer"] == "Chase")
        self.assertEqual(chase["secondary"]["delay_hours"], 12)

    def test_photo_item_name_still_searches_guides(self) -> None:
        retriever = PolicyRetriever(ROOT / "data" / "chunks.json")
        result = compare_cards(
            "smartphone",
            CARDS,
            BENEFITS,
            retriever,
            amount=5000,
            kind="electronics",
        )
        self.assertEqual(result["category"], "electronics")
        self.assertEqual(labels(result["winners"]), ["Capital One Venture X"])
        chase = next(row for row in result["cards"] if row["issuer"] == "Chase")
        self.assertTrue(chase["purchase_protection"].get("source_title") or chase["lines"])

    def test_unrelated_text_does_not_rank_cards(self) -> None:
        result = compare_cards("i am playing cricket today", CARDS, BENEFITS, amount=200)
        self.assertEqual(result["winners"], [])
        self.assertEqual(result["headline"], "Not a purchase")
        self.assertEqual(result["cards"], [])

    def test_unknown_item_does_not_pick_a_winner(self) -> None:
        result = compare_cards("i want to buy something nice", CARDS, BENEFITS, amount=200)
        self.assertEqual(result["winners"], [])
        self.assertEqual(result["headline"], "Need more detail")
        self.assertEqual(len(result["cards"]), 4)

    def test_only_card_is_named_even_without_return_protection(self) -> None:
        result = compare_cards(
            "i want to buy a tv",
            [("Citi", "Strata Premier")],
            BENEFITS,
            amount=200,
        )
        self.assertEqual(labels(result["winners"]), ["Citi Strata Premier"])
        self.assertIn("only card", result["detail"])
        self.assertIn("does not offer return protection", " ".join(result["because"]))

    def test_stated_discount_breaks_an_otherwise_even_match(self) -> None:
        retriever = OfferRetriever("Capital One", "Venture X")
        result = compare_cards(
            "i want to buy a diamond ring",
            CARDS,
            BENEFITS,
            retriever=retriever,
            amount=8000,
        )
        self.assertEqual(labels(result["winners"]), ["Capital One Venture X"])
        self.assertTrue(result["winners"][0]["offers"])
        self.assertIn("statement credit", " ".join(result["because"]))

    def test_real_guides_do_not_invent_a_discount_and_still_cite_the_card(self) -> None:
        retriever = PolicyRetriever(ROOT / "data" / "chunks.json")
        result = compare_cards(
            "i want to buy a sony tv 65 inches from xyz store",
            CARDS,
            BENEFITS,
            retriever=retriever,
            amount=200,
        )
        self.assertEqual(labels(result["winners"]), ["Chase Sapphire Preferred"])
        self.assertFalse(any(row["offers"] for row in result["ranked"]))
        quote = result["winners"][0]["purchase_protection"]["quote"]
        self.assertIsNotNone(quote)
        self.assertEqual(quote["issuer"], "Chase")
        self.assertEqual(quote["card_name"], "Sapphire Preferred")
        self.assertEqual(quote["benefit_type"], "purchase_protection")


if __name__ == "__main__":
    unittest.main()
