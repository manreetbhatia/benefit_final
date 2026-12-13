"""Chunk labels must follow the guide heading, including split PDF lines."""

from __future__ import annotations

import unittest

from ingest import split_sections


class SplitSectionsTest(unittest.TestCase):
    def test_own_line_heading(self) -> None:
        parts = split_sections("Preface\nPurchase Protection\n120 days, $500 per item.\n")
        self.assertEqual(parts[0][0], "general")
        self.assertEqual(parts[1][0], "purchase_protection")
        self.assertIn("120 days", parts[1][1])

    def test_citi_heading_split_across_lines(self) -> None:
        text = "4\nDamage & Theft  \nPurchase Protection\ncovered if damaged or stolen within 90 days.\n"
        parts = split_sections(text)
        types = [label for label, _body in parts]
        self.assertIn("purchase_protection", types)
        body = " ".join(body for label, body in parts if label == "purchase_protection")
        self.assertIn("90 days", body)

    def test_page_without_heading_keeps_the_open_section(self) -> None:
        parts = split_sections("What's Not Covered?\nBoats, automobiles, aircraft.", default="purchase_protection")
        self.assertEqual(parts, [("purchase_protection", "What's Not Covered?\nBoats, automobiles, aircraft.")])

    def test_extended_warranty_stops_purchase_protection(self) -> None:
        text = "still purchase text\nExtended Warranty\nadd 24 Months on Your warranty.\n"
        parts = split_sections(text, default="purchase_protection")
        self.assertEqual(parts[-1][0], "general")
        self.assertIn("24 Months", parts[-1][1])

    def test_trip_delay_reimbursement(self) -> None:
        parts = split_sections("Trip Delay Reimbursement\nstarts at 12 hours, up to $500.\n")
        self.assertEqual(parts[0][0], "trip_delay_insurance")


if __name__ == "__main__":
    unittest.main()
