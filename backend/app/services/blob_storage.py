from __future__ import annotations

import io
import logging
import tempfile
import zipfile
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.config import settings


logger = logging.getLogger(__name__)
SOURCE_SHARD_MAX_BYTES = 16 * 1024 * 1024


class BlobArchiveTooLargeError(Exception):
    pass


def download_uploaded_archive(pathname: str, destination, max_bytes: int) -> int:
    from vercel.blob import sync as blob

    try:
        metadata = blob.head_blob(pathname)
    except blob.BlobNotFoundError as exc:
        raise FileNotFoundError("Uploaded ZIP archive was not found in private storage.") from exc
    if metadata.size > max_bytes:
        raise BlobArchiveTooLargeError
    total = 0
    with blob.stream_blob(pathname, access="private") as download:
        for chunk in download:
            total += len(chunk)
            if total > max_bytes:
                raise BlobArchiveTooLargeError
            destination.write(chunk)
    if total == 0:
        raise ValueError("The uploaded ZIP archive is empty.")
    destination.seek(0)
    return total


def upload_repository_sources(root: Path, files: list[dict[str, Any]], repository_id: str) -> dict[str, str]:
    if not settings.is_vercel:
        return {}

    from vercel.blob import sync as blob

    shards: dict[str, str] = {}
    group: list[dict[str, Any]] = []
    group_size = 0
    shard_number = 0

    def upload_group(items: list[dict[str, Any]]) -> None:
        nonlocal shard_number
        if not items:
            return
        blob_path = f"repositories/{repository_id}/sources/{shard_number:04d}.zip"
        with tempfile.TemporaryFile() as archive_file:
            with zipfile.ZipFile(archive_file, "w", compression=zipfile.ZIP_DEFLATED) as archive:
                for item in items:
                    source_path = _safe_source_path(root, item["path"])
                    archive.write(source_path, arcname=item["path"])
            archive_file.seek(0, 2)
            archive_size = archive_file.tell()
            archive_file.seek(0)
            blob.put_blob(
                blob_path,
                archive_file,
                access="private",
                content_length=archive_size,
                content_type="application/zip",
                allow_overwrite=True,
            )
        for item in items:
            shards[item["path"]] = blob_path
        shard_number += 1

    try:
        for item in files:
            size = int(item.get("size_bytes") or 0)
            if group and group_size + size > SOURCE_SHARD_MAX_BYTES:
                upload_group(group)
                group = []
                group_size = 0
            group.append(item)
            group_size += size
        upload_group(group)
    except Exception:
        uploaded_paths = sorted(set(shards.values()))
        if uploaded_paths:
            try:
                blob.delete_blob(uploaded_paths)
            except Exception:
                logger.exception("Could not clean up incomplete source upload for repository %s", repository_id)
        raise
    logger.info(
        "Persisted repository source files",
        extra={"repository_id": repository_id, "file_count": len(files), "shard_count": shard_number},
    )
    return shards


@lru_cache(maxsize=2)
def _download_source_shard(blob_path: str) -> bytes:
    from vercel.blob import sync as blob

    return blob.get_blob(blob_path, access="private").body


def read_repository_source(root: Path, relative_path: str, max_bytes: int | None = None) -> str:
    repo_id = root.parent.name
    from app.store import store

    repo = store.get(repo_id)
    blob_path = (repo or {}).get("source_shards", {}).get(relative_path)
    if not blob_path:
        raise FileNotFoundError("Repository source file is not present in private storage.")
    with zipfile.ZipFile(io.BytesIO(_download_source_shard(blob_path))) as archive:
        with archive.open(relative_path) as source:
            content = source.read() if max_bytes is None else source.read(max_bytes)
    return content.decode("utf-8", errors="replace")


def delete_repository_blobs(repository: dict[str, Any]) -> None:
    paths = set((repository.get("source_shards") or {}).values())
    upload_path = repository.get("upload_blob_path")
    if upload_path:
        paths.add(upload_path)
    delete_blob_paths(paths)


def delete_blob_paths(paths: set[str] | list[str]) -> None:
    if not paths:
        return
    from vercel.blob import sync as blob

    blob.delete_blob(sorted(set(paths)))
    _download_source_shard.cache_clear()


def restore_repository_sources(repository: dict[str, Any], destination: Path) -> None:
    source_shards = repository.get("source_shards") or {}
    if not source_shards:
        raise FileNotFoundError("Repository source files are not available in private storage.")
    destination.mkdir(parents=True, exist_ok=True)
    for blob_path in sorted(set(source_shards.values())):
        with zipfile.ZipFile(io.BytesIO(_download_source_shard(blob_path))) as archive:
            for entry in archive.infolist():
                if entry.is_dir():
                    continue
                target = _safe_source_path(destination, entry.filename, must_exist=False)
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(entry) as source, target.open("wb") as output:
                    while chunk := source.read(1024 * 256):
                        output.write(chunk)


def _safe_source_path(root: Path, relative_path: str, must_exist: bool = True) -> Path:
    resolved_root = root.resolve()
    path = (resolved_root / relative_path).resolve()
    try:
        path.relative_to(resolved_root)
    except ValueError as exc:
        raise ValueError("Repository source path escapes its extraction directory.") from exc
    if must_exist and not path.is_file():
        raise FileNotFoundError(f"Repository source file is missing: {relative_path}")
    return path
