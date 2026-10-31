from __future__ import annotations

from pathlib import Path

from app.config import settings
from app.services.blob_storage import read_repository_source


def read_repository_text(root: Path, relative_path: str, max_bytes: int | None = None) -> str:
    resolved_root = root.resolve()
    path = (resolved_root / relative_path).resolve()
    try:
        path.relative_to(resolved_root)
    except ValueError as exc:
        raise ValueError("Repository file path escapes its root.") from exc

    if not path.is_file() and settings.is_vercel:
        return read_repository_source(root, relative_path, max_bytes)

    with path.open("rb") as source:
        content = source.read() if max_bytes is None else source.read(max_bytes)
    return content.decode("utf-8", errors="replace")
