"""Identify a buyable item from a photo using Groq vision."""

from __future__ import annotations

import base64
import json
import re
from typing import Callable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from llm_policy import GROQ_ENDPOINT


GROQ_MODELS_ENDPOINT = "https://api.groq.com/openai/v1/models"
VISION_MODEL = "qwen/qwen3.8-27b"
VISION_MODELS = (
    "qwen/qwen3.8-27b",
    "qwen/qwen3.6-27b",
    "meta-models/muse-spark-open",
)
_resolved_vision_model: str | None = None
MAX_IMAGE_BYTES = 8 * 1024 * 1024
PURCHASE_KINDS = (
    "electronics",
    "appliances",
    "clothing",
    "jewelry",
    "household_goods",
    "common_carrier_travel",
)
KIND_ALIASES: dict[str, tuple[str, ...]] = {
    "electronics": (
        "electronics",
        "electronic",
        "television",
        "laptop",
        "computer",
        "smartphone",
        "headphones",
        "console",
        "monitor",
        "speaker",
        "camera",
        "tablet",
        "phone",
        "tv",
    ),
    "appliances": (
        "appliances",
        "appliance",
        "refrigerator",
        "dishwasher",
        "microwave",
        "washer",
        "dryer",
        "fridge",
        "vacuum",
        "oven",
    ),
    "clothing": (
        "clothing",
        "clothes",
        "apparel",
        "jacket",
        "sneakers",
        "shirt",
        "shoes",
        "coat",
        "dress",
        "pants",
    ),
    "jewelry": (
        "jewellery",
        "jewelry",
        "necklace",
        "bracelet",
        "diamond",
        "earring",
        "watch",
        "jewel",
        "ring",
        "gold",
    ),
    "household_goods": (
        "household_goods",
        "household goods",
        "furniture",
        "mattress",
        "household",
        "couch",
        "sofa",
        "table",
        "chair",
        "lamp",
    ),
    "common_carrier_travel": (
        "common_carrier_travel",
        "boarding pass",
        "plane ticket",
        "airline",
        "amtrak",
        "flight ticket",
        "flight",
        "train",
        "travel",
    ),
}
MISS_DETAIL = "This photo is not a product to buy."
VISION_PROMPT = """Look at this photo.
If it shows a product, item, or travel ticket someone could buy, identify it.
If it shows a person, landscape, receipt with no product, document, screenshot of text only, or anything that is not a buyable item, set found to false.
Return JSON only with these keys:
found (boolean), item (short everyday name, empty if found is false), kind (one of electronics, appliances, clothing, jewelry, household_goods, common_carrier_travel, or null).
Use kind null when the item does not fit those categories.
Do not guess a price.
"""


def decode_image_base64(value: str, *, max_bytes: int = MAX_IMAGE_BYTES, label: str = "image") -> bytes:
    """Turn a raw or data-URL base64 payload into bytes."""
    payload = value.strip()
    if "," in payload and payload.lower().startswith("data:"):
        payload = payload.split(",", 1)[1]
    payload = re.sub(r"\s+", "", payload)
    if not payload:
        raise ValueError(f"{label}_base64 is empty")
    padding = (-len(payload)) % 4
    try:
        data = base64.b64decode(payload + ("=" * padding), validate=False)
    except Exception as error:
        raise ValueError(f"{label}_base64 is not valid base64") from error
    if not data:
        raise ValueError(f"{label}_base64 is empty")
    if len(data) > max_bytes:
        raise ValueError(f"{label} is too large")
    return data


def map_kind(kind: str | None, item: str = "") -> str | None:
    """Map a model kind or object name onto Compare's six purchase kinds."""
    raw = (kind or "").strip().lower().replace("-", "_").replace(" ", "_")
    if raw in {"", "null", "none"}:
        raw = ""
    if raw in PURCHASE_KINDS:
        return raw
    blob = f"{kind or ''} {item}".lower().replace("_", " ")
    for name, aliases in KIND_ALIASES.items():
        for alias in aliases:
            if _has_alias(blob, alias):
                return name
    return None


def identify_from_request(
    body: dict[str, object],
    api_key: str,
    identify: Callable[..., dict[str, object]] | None = None,
) -> dict[str, object]:
    """Validate a POST /identify-item body and run identification."""
    image = body.get("image_base64")
    if not isinstance(image, str) or not image.strip():
        raise ValueError("image_base64 is required")
    caller = identify or identify_item
    return caller(decode_image_base64(image), api_key)


def identify_item(
    image_bytes: bytes,
    api_key: str,
    groq_post: Callable[[bytes, str], str] | None = None,
) -> dict[str, object]:
    """Return found/item/kind from an image. Kind is always a Compare kind or null."""
    if not image_bytes:
        raise ValueError("image is empty")
    caller = groq_post or groq_vision
    parsed = _parse_model_json(caller(image_bytes, api_key))
    found = bool(parsed.get("found"))
    item = str(parsed.get("item") or "").strip()
    kind = map_kind(_as_optional_str(parsed.get("kind")), item)
    if not found or not item:
        return {"found": False, "item": "", "kind": None, "detail": MISS_DETAIL}
    return {"found": True, "item": item, "kind": kind}


def pick_vision_model_from_ids(model_ids: list[str]) -> str:
    """Choose the first current Groq vision model the account actually lists."""
    available = set(model_ids)
    for candidate in VISION_MODELS:
        if candidate in available:
            return candidate
    return VISION_MODEL


def list_groq_model_ids(api_key: str) -> list[str]:
    """Return model ids from GET /openai/v1/models."""
    request = Request(
        GROQ_MODELS_ENDPOINT,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/json",
            "User-Agent": "card-benefit-activation-engine/0.1",
        },
        method="GET",
    )
    try:
        with urlopen(request, timeout=30) as response:
            body = json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(_vision_error(error.code, detail, VISION_MODEL)) from error
    except URLError as error:
        raise RuntimeError(f"Could not reach Groq API: {error.reason}") from error
    data = body.get("data") if isinstance(body, dict) else None
    if not isinstance(data, list):
        return []
    ids: list[str] = []
    for item in data:
        if isinstance(item, dict) and isinstance(item.get("id"), str):
            ids.append(item["id"])
    return ids


def groq_vision(image_bytes: bytes, api_key: str, model: str | None = None) -> str:
    """Call Groq chat completions with a vision model. Raises a readable error on failure."""
    global _resolved_vision_model
    if model:
        candidates = [model]
    elif _resolved_vision_model:
        candidates = [_resolved_vision_model]
    else:
        try:
            chosen = pick_vision_model_from_ids(list_groq_model_ids(api_key))
        except RuntimeError as error:
            if "rejected" in str(error).lower():
                raise
            chosen = VISION_MODEL
        candidates = [chosen, *[item for item in VISION_MODELS if item != chosen]]

    last_error: RuntimeError | None = None
    for candidate in candidates:
        try:
            content = _groq_vision_once(image_bytes, api_key, candidate)
            _resolved_vision_model = candidate
            return content
        except RuntimeError as error:
            last_error = error
            message = str(error).lower()
            if any(word in message for word in ("does not exist", "not found", "no usable vision", "decommissioned")):
                _resolved_vision_model = None
                continue
            raise
    raise last_error or RuntimeError("This Groq account has no usable vision model.")


def _groq_vision_once(image_bytes: bytes, api_key: str, model: str) -> str:
    media_type = _media_type(image_bytes)
    payload = {
        "model": model,
        "temperature": 0,
        "max_completion_tokens": 512,
        "reasoning_effort": "none",
        "response_format": {"type": "json_object"},
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": VISION_PROMPT},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:{media_type};base64,{base64.b64encode(image_bytes).decode('ascii')}"
                        },
                    },
                ],
            }
        ],
    }
    request = Request(
        GROQ_ENDPOINT,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "card-benefit-activation-engine/0.1",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=90) as response:
            body = json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(_vision_error(error.code, detail, model)) from error
    except URLError as error:
        raise RuntimeError(f"Could not reach Groq API: {error.reason}") from error
    try:
        message = body["choices"][0]["message"]
        content = message.get("content") or message.get("reasoning") or ""
        return str(content)
    except (KeyError, IndexError, TypeError) as error:
        raise RuntimeError("Groq vision returned an unexpected response.") from error


def _has_alias(blob: str, alias: str) -> bool:
    needle = alias.lower().replace("_", " ")
    return re.search(rf"(?<![a-z0-9]){re.escape(needle)}(?![a-z0-9])", blob) is not None


def _as_optional_str(value: object) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if text.lower() in {"", "null", "none"}:
        return None
    return text


def _parse_model_json(raw: str) -> dict[str, object]:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.S)
        if not match:
            raise RuntimeError("Groq vision did not return valid JSON.") from None
        try:
            parsed = json.loads(match.group(0))
        except json.JSONDecodeError as error:
            raise RuntimeError("Groq vision did not return valid JSON.") from error
    if not isinstance(parsed, dict):
        raise RuntimeError("Groq vision did not return a JSON object.")
    return parsed


def _media_type(image_bytes: bytes) -> str:
    if image_bytes.startswith(b"\x89PNG"):
        return "image/png"
    if image_bytes.startswith(b"RIFF") and image_bytes[8:12] == b"WEBP":
        return "image/webp"
    if image_bytes.startswith(b"GIF8"):
        return "image/gif"
    return "image/jpeg"


def _vision_error(code: int, detail: str, model: str = VISION_MODEL) -> str:
    lowered = detail.lower()
    if code == 401:
        return "The Groq API key was rejected. Check that it is active and has not been revoked."
    if code in {400, 404} and any(word in lowered for word in ("model", "vision", "image", "not found")):
        return (
            "This Groq account has no usable vision model. "
            f"Tried {model}. Provider detail: {detail}"
        )
    if code == 403:
        return f"Groq denied the request (403). Provider detail: {detail}"
    return f"Groq API request failed ({code}): {detail}"


def main() -> None:
    """Print which Groq vision model this account can use. Does not print the API key."""
    from pathlib import Path

    from llm_policy import load_api_key

    key = load_api_key(Path(__file__).resolve().parents[1] / "api.env")
    ids = list_groq_model_ids(key)
    visionish = [
        item
        for item in ids
        if any(token in item.lower() for token in ("qwen3.8", "qwen3.6", "muse-spark", "vision", "-vl-", "llama-4"))
    ]
    chosen = pick_vision_model_from_ids(ids)
    print(f"models listed: {len(ids)}")
    print(f"vision-capable names on this account: {', '.join(visionish) or '(none listed)'}")
    print(f"identify will use: {chosen}")


if __name__ == "__main__":
    main()

