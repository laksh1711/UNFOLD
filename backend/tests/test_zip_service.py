from __future__ import annotations

import io
import tempfile
import unittest
import zipfile
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.services.zip_service import extract_zip


def make_archive(files: dict[str, bytes]) -> io.BytesIO:
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, "w") as zipped:
        for name, content in files.items():
            zipped.writestr(name, content)
    archive.seek(0)
    return archive


class ZipExtractionTests(unittest.TestCase):
    def test_rejects_an_empty_archive_with_a_clear_error(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(HTTPException) as raised:
                extract_zip(
                    UploadFile(filename="empty.zip", file=make_archive({})),
                    Path(directory) / "extracted",
                )

        self.assertIn("empty", raised.exception.detail.lower())

    def test_distinguishes_unsupported_files_from_an_empty_archive(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(HTTPException) as raised:
                extract_zip(
                    UploadFile(filename="binary-only.zip", file=make_archive({"logo.png": b"image"})),
                    Path(directory) / "extracted",
                )

        self.assertIn("no supported source", raised.exception.detail.lower())

    def test_extracts_supported_source_files(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            count = extract_zip(
                UploadFile(
                    filename="source.zip",
                    file=make_archive({"src/main.py": b"print('hello')"}),
                ),
                Path(directory) / "extracted",
            )

        self.assertEqual(count, 1)


if __name__ == "__main__":
    unittest.main()
