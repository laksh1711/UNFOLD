from __future__ import annotations

import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path

from app.config import settings

from app.store import RepositoryStore


class LocalRepositoryStoreTests(unittest.TestCase):
    def setUp(self) -> None:
        folder = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(settings, "storage_dir", Path(folder)))
        self.enterContext(patch.object(settings, "database_url", ""))
        self.store = RepositoryStore()
        self.pool = patch("app.store.get_pool", return_value=None)
        self.pool.start()
        self.addCleanup(self.pool.stop)

    def test_persists_updates_and_returns_public_metadata(self) -> None:
        repository = {
            "id": "repo-1",
            "name": "sample",
            "owner": "local",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "uploaded",
            "stage": "uploaded",
            "error": None,
            "file_count": 0,
            "analysis": None,
        }
        self.store.create(repository)
        updated = self.store.update(
            "repo-1",
            status="ready",
            stage="ready",
            file_count=1,
            analysis={"files": [{"id": "file-1", "path": "main.py"}]},
        )

        self.assertEqual(updated["status"], "ready")
        self.assertEqual(updated["analysis"]["files"][0]["id"], "file-1")
        self.assertEqual(self.store.public("repo-1")["file_count"], 1)
        self.assertEqual(len(self.store.list()), 1)
        reopened = RepositoryStore()
        self.assertEqual(reopened.get("repo-1")["analysis"], updated["analysis"])
        self.assertFalse(reopened.public("repo-1")["saved"])
        reopened.delete("repo-1")
        self.assertIsNone(RepositoryStore().get("repo-1"))

    def test_saved_analysis_survives_restart_and_deletion(self) -> None:
        with TemporaryDirectory() as directory, patch.object(settings, "storage_dir", Path(directory)):
            analysis = {"files": [{"id": "main", "path": "main.py"}]}
            self.store.create({
                "id": "sample", "name": "Sample", "account_id": "alice",
                "created_at": "2026-01-01", "status": "ready", "analysis": analysis,
            })
            self.store.update("sample", saved=True)
            reopened = RepositoryStore()
            self.assertEqual(reopened.list(), [])
            self.assertTrue(reopened.list("alice")[0]["saved"])
            self.assertEqual(reopened.get("sample")["analysis"], analysis)
            reopened.delete("sample")
            self.assertIsNone(RepositoryStore().get("sample"))

    def test_interrupted_analysis_is_resumed_after_restart(self) -> None:
        extract_dir = settings.storage_dir / "repo-3" / "extracted"
        extract_dir.mkdir(parents=True)
        self.store.create(
            {
                "id": "repo-3",
                "name": "sample",
                "owner": "local",
                "created_at": "2026-01-01T00:00:00+00:00",
                "status": "analyzing",
                "stage": "detecting_imports",
                "error": None,
                "extract_dir": str(extract_dir),
                "account_id": "github:3",
                "analysis": None,
            }
        )

        reopened = RepositoryStore()
        resumed, interrupted = reopened.recover_local()

        self.assertEqual(resumed, ["repo-3"])
        self.assertEqual(interrupted, [])
        repository = reopened.get("repo-3")
        self.assertEqual(repository["stage"], "scanning")
        self.assertEqual(repository["status"], "analyzing")

    def test_import_interrupted_before_extraction_is_marked_failed(self) -> None:
        self.store.create(
            {
                "id": "repo-4",
                "name": "sample",
                "owner": "local",
                "created_at": "2026-01-01T00:00:00+00:00",
                "status": "analyzing",
                "stage": "fetching",
                "error": None,
                "extract_dir": str(settings.storage_dir / "repo-4" / "extracted"),
                "analysis": None,
            }
        )

        reopened = RepositoryStore()
        resumed, interrupted = reopened.recover_local()

        self.assertEqual(resumed, [])
        self.assertEqual(interrupted, ["repo-4"])
        repository = reopened.get("repo-4")
        self.assertEqual(repository["status"], "failed")
        self.assertIn("Import this repository again", repository["error"])

    def test_delete_is_idempotent(self) -> None:
        self.assertFalse(self.store.delete("missing"))
        self.store.create(
            {
                "id": "repo-2",
                "name": "sample",
                "created_at": "2026-01-01T00:00:00+00:00",
                "status": "uploaded",
            }
        )

        self.assertTrue(self.store.delete("repo-2"))
        self.assertIsNone(self.store.get("repo-2"))


if __name__ == "__main__":
    unittest.main()
