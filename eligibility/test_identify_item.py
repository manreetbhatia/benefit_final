"""Vision identify maps Groq guesses onto Compare kinds and leaves the form alone on a miss."""

from __future__ import annotations

import base64
import json
import unittest
from unittest.mock import patch

from eligibility.identify_item import (
    MISS_DETAIL,
    VISION_MODEL,
    decode_image_base64,
    identify_from_request,
    identify_item,
    map_kind,
    pick_vision_model_from_ids,
)

try:
    from fastapi.testclient import TestClient
except ImportError:  # pragma: no cover - handler unit tests still run
    TestClient = None


JPEG = b"\xff\xd8\xfffake-jpeg"


def groq_json(payload: dict[str, object]) -> str:
    return json.dumps(payload)


class VisionModelTests(unittest.TestCase):
    def test_prefers_current_qwen_vision_model(self) -> None:
        self.assertEqual(VISION_MODEL, "qwen/qwen3.8-27b")
        self.assertEqual(
            pick_vision_model_from_ids(["openai/gpt-oss-20b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"]),
            "qwen/qwen3.8-27b",
        )

    def test_falls_back_when_account_has_no_listed_vision_model(self) -> None:
        self.assertEqual(pick_vision_model_from_ids(["openai/gpt-oss-20b"]), VISION_MODEL)


class KindMappingTests(unittest.TestCase):
    def test_synonyms_map_onto_compare_kinds(self) -> None:
        self.assertEqual(map_kind("tv", "65 inch screen"), "electronics")
        self.assertEqual(map_kind(None, "sofa"), "household_goods")
        self.assertEqual(map_kind("flight ticket", "Delta boarding pass"), "common_carrier_travel")
        self.assertEqual(map_kind("Jewellery", "diamond ring"), "jewelry")
        self.assertEqual(map_kind("electronics", "unknown gadget"), "electronics")

    def test_unknown_object_has_null_kind(self) -> None:
        self.assertIsNone(map_kind(None, "a potted cactus"))
        self.assertIsNone(map_kind("null", "something odd"))


class IdentifyItemTests(unittest.TestCase):
    def test_mocked_groq_json_fills_item_and_kind(self) -> None:
        result = identify_item(
            JPEG,
            "gsk_test",
            groq_post=lambda _image, _key: groq_json(
                {"found": True, "item": "diamond ring", "kind": "jewelry"}
            ),
        )
        self.assertEqual(
            result,
            {"found": True, "item": "diamond ring", "kind": "jewelry"},
        )

    def test_synonym_kind_is_normalized(self) -> None:
        result = identify_item(
            JPEG,
            "gsk_test",
            groq_post=lambda _image, _key: groq_json({"found": True, "item": "sofa", "kind": "furniture"}),
        )
        self.assertEqual(result["kind"], "household_goods")
        self.assertEqual(result["item"], "sofa")

    def test_unknown_buyable_item_keeps_name_and_null_kind(self) -> None:
        result = identify_item(
            JPEG,
            "gsk_test",
            groq_post=lambda _image, _key: groq_json({"found": True, "item": "potted cactus", "kind": None}),
        )
        self.assertTrue(result["found"])
        self.assertEqual(result["item"], "potted cactus")
        self.assertIsNone(result["kind"])

    def test_person_or_landscape_is_a_miss(self) -> None:
        result = identify_item(
            JPEG,
            "gsk_test",
            groq_post=lambda _image, _key: groq_json({"found": False, "item": "a person", "kind": None}),
        )
        self.assertEqual(
            result,
            {"found": False, "item": "", "kind": None, "detail": MISS_DETAIL},
        )

    def test_data_url_decodes(self) -> None:
        encoded = "data:image/jpeg;base64," + base64.b64encode(JPEG).decode("ascii")
        self.assertEqual(decode_image_base64(encoded), JPEG)


class IdentifyRouteTests(unittest.TestCase):
    def test_handler_returns_stubbed_identify_result(self) -> None:
        hit = {"found": True, "item": "diamond ring", "kind": "jewelry"}
        encoded = base64.b64encode(JPEG).decode("ascii")
        seen: list[tuple[bytes, str]] = []

        def stub(image_bytes: bytes, api_key: str) -> dict[str, object]:
            seen.append((image_bytes, api_key))
            return hit

        result = identify_from_request({"image_base64": encoded}, "gsk_test", identify=stub)
        self.assertEqual(result, hit)
        self.assertEqual(seen, [(JPEG, "gsk_test")])

    def test_handler_requires_image(self) -> None:
        with self.assertRaisesRegex(ValueError, "image_base64 is required"):
            identify_from_request({}, "gsk_test", identify=lambda *_args: {})

    @unittest.skipUnless(TestClient, "fastapi not installed")
    def test_fastapi_route_uses_stubbed_identify(self) -> None:
        from api.main import app

        hit = {"found": True, "item": "diamond ring", "kind": "jewelry"}
        with patch("api.main._engine", return_value=([], None, "gsk_test")), patch(
            "api.main.identify_from_request", return_value=hit
        ):
            client = TestClient(app)
            response = client.post(
                "/identify-item",
                json={"image_base64": base64.b64encode(JPEG).decode("ascii")},
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), hit)


if __name__ == "__main__":
    unittest.main()
