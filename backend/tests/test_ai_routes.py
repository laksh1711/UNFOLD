from __future__ import annotations

import unittest
from unittest.mock import patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.routes import ai


class ChatStreamTests(unittest.TestCase):
    def setUp(self) -> None:
        app = FastAPI()
        app.include_router(ai.router)
        self.client = TestClient(app)
        self.analysis = {
            "files": [],
            "raw_files": [],
            "entry_points": [],
            "languages": {},
            "frameworks": [],
            "libraries": [],
        }

    def test_stream_errors_are_returned_as_complete_sse_events(self) -> None:
        with (
            patch(
                "app.routes.ai._ready",
                return_value={"analysis": self.analysis, "chat": [], "extract_dir": "/tmp/repository"},
            ),
            patch("app.routes.ai.retrieve_context", return_value=[]),
            patch("app.routes.ai.architecture_brief", return_value=""),
            patch("app.routes.ai.stream_generate", side_effect=RuntimeError("provider failed")),
            patch("app.routes.ai.stream_error_message", return_value="Gemma could not generate a response."),
        ):
            response = self.client.post(
                "/api/repositories/test/chat",
                json={"message": "Explain this project.", "history": []},
            )

        self.assertEqual(response.status_code, 200)
        self.assertIn('data: {"status": "started"}', response.text)
        self.assertIn('data: {"error": "Gemma could not generate a response."}', response.text)
        self.assertTrue(response.text.endswith("\n\n"))

    def test_missing_gemma_configuration_is_sent_to_the_chat_client(self) -> None:
        with (
            patch(
                "app.routes.ai._ready",
                return_value={"analysis": self.analysis, "chat": [], "extract_dir": "/tmp/repository"},
            ),
            patch("app.routes.ai.retrieve_context", return_value=[]),
            patch("app.routes.ai.architecture_brief", return_value=""),
            patch(
                "app.routes.ai.stream_generate",
                side_effect=HTTPException(503, "Gemma is not configured."),
            ),
        ):
            response = self.client.post(
                "/api/repositories/test/chat",
                json={"message": "Explain this project.", "history": []},
            )

        self.assertEqual(response.status_code, 200)
        self.assertIn('data: {"error": "Gemma is not configured."}', response.text)

    def test_successful_stream_has_a_terminal_completion_event(self) -> None:
        with (
            patch(
                "app.routes.ai._ready",
                return_value={"analysis": self.analysis, "chat": [], "extract_dir": "/tmp/repository"},
            ),
            patch("app.routes.ai.retrieve_context", return_value=[]),
            patch("app.routes.ai.architecture_brief", return_value=""),
            patch("app.routes.ai.stream_generate", return_value=iter(["Project overview."])),
            patch("app.routes.ai.store.update"),
        ):
            response = self.client.post(
                "/api/repositories/test/chat",
                json={"message": "Explain this project.", "history": []},
            )

        self.assertEqual(response.status_code, 200)
        self.assertIn('data: {"text": "Project overview."}', response.text)
        self.assertIn('data: {"done": true, "model":', response.text)
