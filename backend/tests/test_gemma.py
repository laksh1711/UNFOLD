from __future__ import annotations

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException
from google.genai.errors import APIError

from app.ai.gemma import generate, stream_generate


class GemmaStreamTests(unittest.TestCase):
    def test_client_remains_open_until_the_lazy_response_stream_finishes(self) -> None:
        state = {"open": False, "closed": False}

        class FakeClient:
            models = SimpleNamespace()

            def __enter__(self):
                state["open"] = True
                self.models.generate_content_stream = self.generate_content_stream
                return self

            def __exit__(self, _exc_type, _exc_value, _traceback):
                state["open"] = False
                state["closed"] = True

            def generate_content_stream(self, **_kwargs):
                if not state["open"]:
                    raise RuntimeError("Cannot send a request, as the client has been closed.")
                yield SimpleNamespace(text="First chunk")
                if not state["open"]:
                    raise RuntimeError("Client closed before the stream completed.")
                yield SimpleNamespace(text="Second chunk")

        with patch("app.ai.gemma.client", return_value=FakeClient()):
            chunks = list(stream_generate("Explain this project."))

        self.assertEqual(chunks, ["First chunk", "Second chunk"])
        self.assertTrue(state["closed"])


class GemmaGenerateTests(unittest.TestCase):
    def test_client_remains_open_until_a_non_streaming_request_finishes(self) -> None:
        state = {"open": False, "closed": False}

        class FakeModels:
            def generate_content(self, **_kwargs):
                if not state["open"]:
                    raise RuntimeError("Cannot send a request, as the client has been closed.")
                return SimpleNamespace(text="Generated summary.")

        class FakeClient:
            models = FakeModels()

            def __enter__(self):
                state["open"] = True
                return self

            def __exit__(self, _exc_type, _exc_value, _traceback):
                state["open"] = False
                state["closed"] = True

        with patch("app.ai.gemma.client", return_value=FakeClient()):
            text = generate("Summarize this file.")

        self.assertEqual(text, "Generated summary.")
        self.assertTrue(state["closed"])

    def test_unavailable_model_returns_a_safe_configuration_error(self) -> None:
        class FakeModels:
            def generate_content(self, **_kwargs):
                raise APIError(404, {"message": "model not found"})

        class FakeClient:
            models = FakeModels()

            def __enter__(self):
                return self

            def __exit__(self, _exc_type, _exc_value, _traceback):
                return None

        with patch("app.ai.gemma.client", return_value=FakeClient()):
            with self.assertRaises(HTTPException) as raised:
                generate("Summarize this file.")

        self.assertEqual(raised.exception.status_code, 503)
        self.assertIn("GEMMA_MODEL", raised.exception.detail)

    def test_invalid_api_key_returns_a_safe_configuration_error(self) -> None:
        class FakeModels:
            def generate_content(self, **_kwargs):
                raise APIError(403, {"message": "API key invalid"})

        class FakeClient:
            models = FakeModels()

            def __enter__(self):
                return self

            def __exit__(self, _exc_type, _exc_value, _traceback):
                return None

        with patch("app.ai.gemma.client", return_value=FakeClient()):
            with self.assertRaises(HTTPException) as raised:
                generate("Summarize this file.")

        self.assertEqual(raised.exception.status_code, 503)
        self.assertIn("authentication", raised.exception.detail)

    def test_quota_errors_preserve_the_rate_limit_status(self) -> None:
        class FakeModels:
            def generate_content(self, **_kwargs):
                raise APIError(429, {"message": "quota exceeded"})

        class FakeClient:
            models = FakeModels()

            def __enter__(self):
                return self

            def __exit__(self, _exc_type, _exc_value, _traceback):
                return None

        with patch("app.ai.gemma.client", return_value=FakeClient()):
            with self.assertRaises(HTTPException) as raised:
                generate("Summarize this file.")

        self.assertEqual(raised.exception.status_code, 429)
        self.assertIn("rate limited", raised.exception.detail)

    def test_missing_api_key_returns_a_configuration_error(self) -> None:
        with patch("app.ai.gemma.settings.gemini_api_key", ""):
            with self.assertRaises(HTTPException) as raised:
                generate("Summarize this file.")

        self.assertEqual(raised.exception.status_code, 503)
        self.assertIn("GEMINI_API_KEY", raised.exception.detail)


if __name__ == "__main__":
    unittest.main()
