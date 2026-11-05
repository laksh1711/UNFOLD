from __future__ import annotations

import unittest
import tempfile
import socket
import urllib.error
from pathlib import Path
from unittest.mock import Mock, call, patch

from fastapi import HTTPException

from app.services.github_service import (
    GitHubImportError,
    _github_api_json,
    _resolve_ref,
    _scan_for_supported_files,
    parse_github_url,
)


class GitHubUrlTests(unittest.TestCase):
    def test_parses_repository_and_git_suffix(self) -> None:
        target = parse_github_url("https://github.com/owner/repository.git")

        self.assertEqual((target.owner, target.repository, target.ref_path), ("owner", "repository", ()))

    def test_parses_tree_branch_and_nested_path(self) -> None:
        target = parse_github_url(
            "https://github.com/owner/repository/tree/feature/new-ui/src/App.tsx"
        )

        self.assertEqual(
            (target.owner, target.repository, target.ref_path),
            ("owner", "repository", ("feature", "new-ui", "src", "App.tsx")),
        )

    def test_parses_blob_file_url_and_ignores_line_fragment(self) -> None:
        target = parse_github_url(
            "https://github.com/owner/repository/blob/main/README.md?plain=1#L10"
        )

        self.assertEqual(target.ref_path, ("main", "README.md"))

    def test_rejects_non_repository_github_pages(self) -> None:
        with self.assertRaises(HTTPException) as raised:
            parse_github_url("https://github.com/owner/repository/issues")

        self.assertEqual(raised.exception.status_code, 400)
        self.assertIn("repository URL", raised.exception.detail)

    def test_resolves_branch_names_with_slashes_before_paths(self) -> None:
        with patch(
            "app.services.github_service._github_api_json",
            side_effect=[None, None, {"sha": "commit"}],
        ) as request:
            resolved = _resolve_ref(
                "owner",
                "repository",
                ("feature", "new-ui", "src", "App.tsx"),
            )

        self.assertEqual(resolved, "feature/new-ui")
        self.assertEqual(
            request.call_args_list,
            [
                call(
                    "https://api.github.com/repos/owner/repository/commits/"
                    "feature%2Fnew-ui%2Fsrc%2FApp.tsx",
                    not_found_ok=True,
                ),
                call(
                    "https://api.github.com/repos/owner/repository/commits/"
                    "feature%2Fnew-ui%2Fsrc",
                    not_found_ok=True,
                ),
                call(
                    "https://api.github.com/repos/owner/repository/commits/"
                    "feature%2Fnew-ui",
                    not_found_ok=True,
                ),
            ],
        )


class GitHubResponseTests(unittest.TestCase):
    def test_distinguishes_repository_not_found_from_other_failures(self) -> None:
        response = Mock()
        response.open.side_effect = urllib.error.HTTPError(
            "https://api.github.com/repos/owner/repository",
            404,
            "Not Found",
            {},
            None,
        )
        with patch("app.services.github_service.urllib.request.build_opener", return_value=response):
            with self.assertRaisesRegex(GitHubImportError, "not found or private/inaccessible"):
                _github_api_json("https://api.github.com/repos/owner/repository")

    def test_reports_github_rate_limit(self) -> None:
        response = Mock()
        response.open.side_effect = urllib.error.HTTPError(
            "https://api.github.com/repos/owner/repository",
            403,
            "Forbidden",
            {"X-RateLimit-Remaining": "0"},
            None,
        )
        with patch("app.services.github_service.urllib.request.build_opener", return_value=response):
            with self.assertRaisesRegex(GitHubImportError, "rate limit"):
                _github_api_json("https://api.github.com/repos/owner/repository")

    def test_reports_github_server_errors(self) -> None:
        response = Mock()
        response.open.side_effect = urllib.error.HTTPError(
            "https://api.github.com/repos/owner/repository",
            503,
            "Service Unavailable",
            {},
            None,
        )
        with patch("app.services.github_service.urllib.request.build_opener", return_value=response):
            with self.assertRaisesRegex(GitHubImportError, "temporarily unavailable"):
                _github_api_json("https://api.github.com/repos/owner/repository")

    def test_reports_request_timeouts_separately(self) -> None:
        response = Mock()
        response.open.side_effect = TimeoutError()
        with patch("app.services.github_service.urllib.request.build_opener", return_value=response):
            with self.assertRaisesRegex(GitHubImportError, "timed out"):
                _github_api_json("https://api.github.com/repos/owner/repository")

    def test_reports_dns_failures_without_claiming_github_is_down(self) -> None:
        response = Mock()
        response.open.side_effect = urllib.error.URLError(socket.gaierror("name resolution failed"))
        with patch("app.services.github_service.urllib.request.build_opener", return_value=response):
            with self.assertLogs("app.services.github_service", level="WARNING") as logs:
                with self.assertRaisesRegex(GitHubImportError, "resolve GitHub's hostname"):
                    _github_api_json("https://api.github.com/repos/owner/repository")

        self.assertIn("name resolution failed", "\n".join(logs.output))


class GitHubRepositoryContentTests(unittest.TestCase):
    def test_detects_an_empty_repository(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            self.assertEqual(_scan_for_supported_files(Path(directory)), (False, False))

    def test_distinguishes_unsupported_files_from_an_empty_repository(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            (Path(directory) / "logo.png").write_bytes(b"image")

            self.assertEqual(_scan_for_supported_files(Path(directory)), (False, True))

    def test_detects_supported_source_files(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            (Path(directory) / "main.py").write_text("print('hello')", encoding="utf-8")

            self.assertEqual(_scan_for_supported_files(Path(directory)), (True, True))


if __name__ == "__main__":
    unittest.main()
