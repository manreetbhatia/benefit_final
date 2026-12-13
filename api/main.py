"""HTTP entry point for a single eligibility check."""

from __future__ import annotations

import logging
import sys
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

logger = logging.getLogger("uvicorn.error")


ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from eligibility.compare_cards import compare_cards  # noqa: E402
from eligibility.identify_item import identify_from_request  # noqa: E402
from eligibility.purchase_lookup import lookup_purchase  # noqa: E402
from eligibility.transcribe import transcribe_from_request  # noqa: E402
from eligibility.reasoner import DEFAULT_MODEL, reason  # noqa: E402
from eligibility.rules import load_benefits  # noqa: E402
from llm_policy import load_api_key  # noqa: E402
from retriever import PolicyRetriever  # noqa: E402


app = FastAPI(title="Card Benefit Activation Engine", version="0.1")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
BENEFITS_PATH = ROOT / "benefits_data.json"
CHUNKS_PATH = ROOT / "data" / "chunks.json"
API_KEY_PATH = ROOT / "api.env"


def _api_key() -> str:
    key = getattr(app.state, "api_key", None)
    if key is None:
        app.state.api_key = load_api_key(API_KEY_PATH)
        key = app.state.api_key
        logger.info("loaded Groq API key from env")
    return key


def _engine() -> tuple[list[dict[str, Any]], PolicyRetriever, str]:
    benefits = getattr(app.state, "benefits", None)
    retriever = getattr(app.state, "retriever", None)
    if benefits is None or retriever is None:
        logger.info("loading benefits table and RAG chunk index into memory")
        app.state.benefits = load_benefits(BENEFITS_PATH)
        app.state.retriever = PolicyRetriever(CHUNKS_PATH)
        logger.info("RAG index ready: %s chunks", len(app.state.retriever.chunks))
    return app.state.benefits, app.state.retriever, _api_key()


@app.middleware("http")
async def log_requests(request: Request, call_next):  # type: ignore[no-untyped-def]
    logger.info("API request %s %s", request.method, request.url.path)
    response = await call_next(request)
    logger.info("API response %s %s -> %s", request.method, request.url.path, response.status_code)
    return response


def _phone_comparison(result: dict[str, Any]) -> dict[str, Any]:
    parsed = result.get("parsed") or {}

    def slim(row: dict[str, Any]) -> dict[str, Any]:
        return {
            "issuer": row["issuer"],
            "card_name": row["card_name"],
            "label": row["label"],
            "in_table": row["in_table"],
            "score": row["score"],
            "lines": row["lines"],
        }

    return {
        "amount": result.get("amount"),
        "category": result.get("category"),
        "item": parsed.get("item") or "",
        "merchant": parsed.get("merchant"),
        "size": parsed.get("size"),
        "notes": parsed.get("notes") or [],
        "cards": [slim(row) for row in result.get("cards") or []],
        "winners": [slim(row) for row in result.get("winners") or []],
        "headline": result.get("headline"),
        "detail": result.get("detail"),
        "because": result.get("because") or [],
        "rag_used": True,
    }


@app.get("/health")
def health() -> dict[str, str]:
    logger.info("health: RAG not called")
    return {"status": "ok"}


@app.post("/transcribe")
def transcribe(body: dict[str, Any]) -> dict[str, Any]:
    logger.info("transcribe: Groq Whisper; RAG not searched")
    try:
        return transcribe_from_request(body, _api_key())
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except Exception as error:
        raise HTTPException(status_code=502, detail=str(error)) from error


@app.post("/identify-item")
def identify(body: dict[str, Any]) -> dict[str, Any]:
    logger.info("identify-item: Groq vision only; RAG not searched")
    try:
        return identify_from_request(body, _api_key())
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except Exception as error:
        raise HTTPException(status_code=502, detail=str(error)) from error


@app.post("/compare-cards")
def compare(body: dict[str, Any]) -> dict[str, Any]:
    prompt = body.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        raise HTTPException(status_code=422, detail="prompt is required")
    raw_cards = body.get("cards")
    if not isinstance(raw_cards, list) or not raw_cards:
        raise HTTPException(status_code=422, detail="cards is required")
    pairs: list[tuple[str, str]] = []
    for card in raw_cards:
        if not isinstance(card, dict):
            continue
        issuer = card.get("issuer")
        name = card.get("card_name")
        if isinstance(issuer, str) and isinstance(name, str) and issuer.strip() and name.strip():
            pairs.append((issuer.strip(), name.strip()))
    if not pairs:
        raise HTTPException(status_code=422, detail="cards is required")
    amount = body.get("amount")
    price: float | None = None
    if isinstance(amount, (int, float)) and amount > 0:
        price = float(amount)
    kind = body.get("kind") if isinstance(body.get("kind"), str) else None
    logger.info(
        "compare-cards: RAG ranking for %s cards prompt=%r kind=%s amount=%s",
        len(pairs),
        prompt[:160],
        kind,
        price,
    )
    benefits, retriever, _api_key_value = _engine()
    result = compare_cards(prompt, pairs, benefits, retriever, amount=price, kind=kind)
    logger.info(
        "compare-cards: RAG finished headline=%s winners=%s",
        result.get("headline"),
        [row.get("label") for row in result.get("winners") or []],
    )
    return _phone_comparison(result)


@app.post("/lookup-purchase")
def lookup(body: dict[str, Any]) -> dict[str, Any]:
    prompt = body.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        raise HTTPException(status_code=422, detail="prompt is required")
    logger.info("lookup-purchase: RAG will search the guide index")
    _benefits, retriever, _api_key = _engine()
    return lookup_purchase(
        prompt,
        retriever,
        issuer=body.get("issuer"),
        card_name=body.get("card_name"),
    )


@app.post("/check-eligibility")
def check_eligibility(transaction: dict[str, Any]) -> dict[str, Any]:
    required = {
        "issuer",
        "card_name",
        "category",
        "amount",
        "purchase_date",
        "payment_amount_on_card",
        "event",
        "evidence_available",
    }
    missing = sorted(required - transaction.keys())
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing fields: {', '.join(missing)}")
    if not isinstance(transaction.get("event"), dict):
        raise HTTPException(status_code=422, detail="event must be an object")
    logger.info("check-eligibility: RAG evidence + Groq reasoner")
    benefits, retriever, api_key = _engine()
    try:
        return reason(transaction, benefits, retriever, api_key, DEFAULT_MODEL)
    except Exception as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
