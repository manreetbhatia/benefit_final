"""Spoken product descriptions become text without calling RAG."""

from __future__ import annotations

import base64
import unittest

from eligibility.transcribe import transcribe_from_request


AUDIO = b"fake-m4a-bytes"


class TranscribeTests(unittest.TestCase):
    def test_whisper_text_is_returned(self) -> None:
        encoded = base64.b64encode(AUDIO).decode("ascii")
        result = transcribe_from_request(
            {"audio_base64": encoded, "mime": "audio/mp4"},
            "gsk_test",
            groq_post=lambda _audio, _key, _mime: " a black smartphone from the Apple store ",
        )
        self.assertEqual(result, {"text": "a black smartphone from the Apple store"})

    def test_requires_audio(self) -> None:
        with self.assertRaisesRegex(ValueError, "audio_base64 is required"):
            transcribe_from_request({}, "gsk_test", groq_post=lambda *_args: "hi")

    def test_empty_speech_is_a_miss(self) -> None:
        encoded = base64.b64encode(AUDIO).decode("ascii")
        with self.assertRaisesRegex(ValueError, "No speech was heard"):
            transcribe_from_request(
                {"audio_base64": encoded},
                "gsk_test",
                groq_post=lambda *_args: "  ",
            )


if __name__ == "__main__":
    unittest.main()
