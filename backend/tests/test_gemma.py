from __future__ import annotations

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app.ai.gemma import stream_generate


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


if __name__ == "__main__":
    unittest.main()
