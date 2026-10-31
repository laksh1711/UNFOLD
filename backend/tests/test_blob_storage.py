from __future__ import annotations

import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from app.services.blob_storage import (
    _safe_source_path,
    read_repository_source,
    restore_repository_sources,
    upload_repository_sources,
)


class BlobSourceStorageTests(unittest.TestCase):
    def test_uploads_private_source_shards_without_exceeding_target_group_size(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "one.py").write_text("one", encoding="utf-8")
            (root / "two.py").write_text("two", encoding="utf-8")
            records = [
                {"path": "one.py", "size_bytes": 3},
                {"path": "two.py", "size_bytes": 3},
            ]
            with (
                patch("app.services.blob_storage.settings", SimpleNamespace(is_vercel=True)),
                patch("vercel.blob.sync.put_blob") as put_blob,
                patch("app.services.blob_storage.SOURCE_SHARD_MAX_BYTES", 4),
            ):
                locations = upload_repository_sources(root, records, "repo-1")

        self.assertEqual(len(set(locations.values())), 2)
        self.assertEqual(put_blob.call_count, 2)
        self.assertTrue(all(call.kwargs["access"] == "private" for call in put_blob.call_args_list))

    def test_reads_a_selected_file_from_its_private_source_shard(self) -> None:
        source_bundle = io.BytesIO()
        with zipfile.ZipFile(source_bundle, "w") as archive:
            archive.writestr("src/main.py", "print('hello')\n")
        with (
            patch("app.store.store.get", return_value={"source_shards": {"src/main.py": "repositories/r/s.zip"}}),
            patch("app.services.blob_storage._download_source_shard", return_value=source_bundle.getvalue()),
        ):
            content = read_repository_source(Path("/tmp/r/extracted"), "src/main.py", max_bytes=8)

        self.assertEqual(content, "print('h")

    def test_restores_only_blob_files_into_the_temporary_analysis_directory(self) -> None:
        source_bundle = io.BytesIO()
        with zipfile.ZipFile(source_bundle, "w") as archive:
            archive.writestr("src/main.py", "print('hello')\n")
        repository = {"source_shards": {"src/main.py": "repositories/r/s.zip"}}
        with tempfile.TemporaryDirectory() as temp_dir, patch(
            "app.services.blob_storage._download_source_shard",
            return_value=source_bundle.getvalue(),
        ):
            destination = Path(temp_dir) / "extracted"
            restore_repository_sources(repository, destination)

            self.assertEqual((destination / "src/main.py").read_text(encoding="utf-8"), "print('hello')\n")

    def test_rejects_source_paths_that_escape_the_repository(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            with self.assertRaisesRegex(ValueError, "escapes"):
                _safe_source_path(Path(temp_dir), "../outside.py")


if __name__ == "__main__":
    unittest.main()
