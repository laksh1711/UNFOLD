from __future__ import annotations

import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from app.store import RepositoryStore


class LocalRepositoryStoreTests(unittest.TestCase):
    def setUp(self) -> None:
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
