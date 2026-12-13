"""Turn a spoken product description into text with Groq Whisper."""

from __future__ import annotations

import json
import logging
import uuid
from typing import Callable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from eligibility.identify_item import decode_image_base64

logger = logging.getLogger("uvicorn.error")

GROQ_TRANSCRIBE_ENDPOINT = "https://api.groq.com/openai/v1/audio/transcriptions"
WHISPER_MODEL = "whisper-large-v3-turbo"
MAX_AUDIO_BYTES = 20 * 1024 * 1024


def transcribe_from_request(
    body: dict[str, object],
    api_key: str,
    groq_post: Callable[[bytes, str, str], str] | None = None,
) -> dict[str, object]:
    """Validate a POST /transcribe body and run Whisper."""
    audio = body.get("audio_base64")
    if not isinstance(audio, str) or not audio.strip():
        raise ValueError("audio_base64 is required")
    mime = body.get("mime")
    media_type = mime.strip() if isinstance(mime, str) and mime.strip() else "audio/mp4"
    audio_bytes = decode_image_base64(audio, max_bytes=MAX_AUDIO_BYTES, label="audio")
    caller = groq_post or groq_transcribe
    text = caller(audio_bytes, api_key, media_type).strip()
    if not text:
        raise ValueError("No speech was heard. Try again.")
    logger.info("transcribe: Whisper returned %s characters", len(text))
    return {"text": text}


def groq_transcribe(audio_bytes: bytes, api_key: str, media_type: str = "audio/mp4") -> str:
    """Call Groq Whisper. Raises a readable error on failure."""
    filename = _filename(media_type)
    boundary = uuid.uuid4().hex
    chunks = [
        f"--{boundary}\r\n".encode("utf-8"),
        b'Content-Disposition: form-data; name="model"\r\n\r\n',
        f"{WHISPER_MODEL}\r\n".encode("utf-8"),
        f"--{boundary}\r\n".encode("utf-8"),
        b'Content-Disposition: form-data; name="response_format"\r\n\r\n',
        b"json\r\n",
        f"--{boundary}\r\n".encode("utf-8"),
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'.encode("utf-8"),
        f"Content-Type: {media_type}\r\n\r\n".encode("utf-8"),
        audio_bytes,
        f"\r\n--{boundary}--\r\n".encode("utf-8"),
    ]
    request = Request(
        GROQ_TRANSCRIBE_ENDPOINT,
        data=b"".join(chunks),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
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
        raise RuntimeError(_transcribe_error(error.code, detail)) from error
    except URLError as error:
        raise RuntimeError(f"Could not reach Groq API: {error.reason}") from error
    text = body.get("text") if isinstance(body, dict) else None
    if not isinstance(text, str):
        raise RuntimeError("Groq Whisper returned an unexpected response.")
    return text


def _filename(media_type: str) -> str:
    lowered = media_type.lower()
    if "wav" in lowered:
        return "speech.wav"
    if "webm" in lowered:
        return "speech.webm"
    if "mpeg" in lowered or "mp3" in lowered:
        return "speech.mp3"
    if "ogg" in lowered:
        return "speech.ogg"
    return "speech.m4a"


def _transcribe_error(code: int, detail: str) -> str:
    if code == 401:
        return "The Groq API key was rejected. Check that it is active and has not been revoked."
    if code == 403:
        return f"Groq denied the request (403). Provider detail: {detail}"
    return f"Groq transcription failed ({code}): {detail}"
