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


class FileSummaryRouteTests(unittest.TestCase):
    def setUp(self) -> None:
        app = FastAPI()
        app.include_router(ai.router)
        self.client = TestClient(app)
        self.repository_id = "test-repository"
        self.file_id = "source-file"
        self.public_file = {
            "id": self.file_id,
            "path": "src/main.py",
            "category": "File",
            "exports": ["main"],
            "internal_dependencies": [],
            "dependents": [],
        }
        self.analysis = {
            "files": [self.public_file],
            "raw_files": [{"id": self.file_id, "path": "src/main.py"}],
        }
        self.repository = {
            "analysis": self.analysis,
            "extract_dir": "/tmp/repository",
            "summaries": {},
            "status": "ready",
        }

    def _request_summary(self):
        return self.client.post(
            f"/api/repositories/{self.repository_id}/files/{self.file_id}/summarize",
        )

    def test_generates_and_persists_a_python_file_summary(self) -> None:
        with (
            patch("app.routes.ai._ready", return_value=self.repository),
            patch("app.routes.ai.read_repository_text", return_value="def main():\n    return 'hello'\n"),
            patch("app.routes.ai.retrieve_context", return_value=[]),
            patch("app.routes.ai.generate", return_value="Defines the application entry point."),
            patch("app.routes.ai.store.update") as update,
        ):
            response = self._request_summary()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["summary"], "Defines the application entry point.")
        update.assert_called_once_with(
            self.repository_id,
            summaries={self.file_id: "Defines the application entry point."},
        )

    def test_large_source_is_bounded_in_the_model_prompt(self) -> None:
        source = "x" * 4_000 + "SOURCE_TAIL_MUST_NOT_BE_SENT"
        with (
            patch("app.routes.ai._ready", return_value=self.repository),
            patch("app.routes.ai.read_repository_text", return_value=source),
            patch("app.routes.ai.retrieve_context", return_value=[]),
            patch("app.routes.ai.generate", return_value="Summary.") as generate,
            patch("app.routes.ai.store.update"),
        ):
            response = self._request_summary()

        self.assertEqual(response.status_code, 200)
        prompt = generate.call_args.args[0]
        self.assertIn("x" * 4_000, prompt)
        self.assertNotIn("SOURCE_TAIL_MUST_NOT_BE_SENT", prompt)

    def test_supported_file_categories_are_included_in_the_prompt(self) -> None:
        for category in ("Config", "API", "Component"):
            with self.subTest(category=category):
                self.public_file["category"] = category
                with (
                    patch("app.routes.ai._ready", return_value=self.repository),
                    patch("app.routes.ai.read_repository_text", return_value="export default {};"),
                    patch("app.routes.ai.retrieve_context", return_value=[]),
                    patch("app.routes.ai.generate", return_value="Summary.") as generate,
                    patch("app.routes.ai.store.update"),
                ):
                    response = self._request_summary()

                self.assertEqual(response.status_code, 200)
                self.assertIn(f"Category: {category}", generate.call_args.args[0])

    def test_empty_source_returns_a_validation_error_without_calling_gemma(self) -> None:
        with (
            patch("app.routes.ai._ready", return_value=self.repository),
            patch("app.routes.ai.read_repository_text", return_value=" \n\t"),
            patch("app.routes.ai.generate") as generate,
        ):
            response = self._request_summary()

        self.assertEqual(response.status_code, 422)
        self.assertIn("no readable source", response.json()["detail"])
        generate.assert_not_called()

    def test_secret_patterns_are_redacted_before_calling_gemma(self) -> None:
        source = 'api_key = "this_is_a_sensitive_value_12345"'
        with (
            patch("app.routes.ai._ready", return_value=self.repository),
            patch("app.routes.ai.read_repository_text", return_value=source),
            patch("app.routes.ai.retrieve_context", return_value=[]),
            patch("app.routes.ai.generate", return_value="Summary.") as generate,
            patch("app.routes.ai.store.update"),
        ):
            response = self._request_summary()

        self.assertEqual(response.status_code, 200)
        prompt = generate.call_args.args[0]
        self.assertNotIn("this_is_a_sensitive_value_12345", prompt)
        self.assertIn("[REDACTED]", prompt)

    def test_unavailable_source_returns_a_clear_not_found_error(self) -> None:
        with (
            patch("app.routes.ai._ready", return_value=self.repository),
            patch("app.routes.ai.read_repository_text", side_effect=FileNotFoundError),
            patch("app.routes.ai.generate") as generate,
        ):
            response = self._request_summary()

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["detail"], "Repository source file is unavailable.")
        generate.assert_not_called()

    def test_failed_summary_can_be_retried_successfully(self) -> None:
        with (
            patch("app.routes.ai._ready", return_value=self.repository),
            patch("app.routes.ai.read_repository_text", return_value="def main(): pass"),
            patch("app.routes.ai.retrieve_context", return_value=[]),
            patch(
                "app.routes.ai.generate",
                side_effect=[HTTPException(503, "Gemma is temporarily unavailable."), "Generated on retry."],
            ) as generate,
            patch("app.routes.ai.store.update"),
        ):
            failed_response = self._request_summary()
            successful_response = self._request_summary()

        self.assertEqual(failed_response.status_code, 503)
        self.assertEqual(failed_response.json()["detail"], "Gemma is temporarily unavailable.")
        self.assertEqual(successful_response.status_code, 200)
        self.assertEqual(successful_response.json()["summary"], "Generated on retry.")
        self.assertEqual(generate.call_count, 2)
