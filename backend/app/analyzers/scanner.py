from __future__ import annotations

from pathlib import Path
from typing import Any

from app.config import settings
from app.utils.ids import file_id_for
from app.utils.secrets import is_secret_file


IGNORE_DIRS = {
    "node_modules",
    ".git",
    ".next",
    "dist",
    "build",
    "coverage",
    "__pycache__",
    ".venv",
    "venv",
    "vendor",
    ".idea",
    ".vscode",
    ".turbo",
    ".cache",
    "out",
}

IGNORE_FILES = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "poetry.lock",
    "uv.lock",
    ".ds_store",
}

SOURCE_EXTS = {
    ".py",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".json",
    ".css",
    ".scss",
    ".html",
    ".md",
}

BINARY_EXTS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".pdf",
    ".zip",
    ".gz",
    ".woff",
    ".woff2",
    ".ttf",
    ".eot",
    ".mp4",
    ".exe",
    ".dll",
    ".so",
    ".dylib",
}

# Lines of code = physical lines that contain at least one non-whitespace character.
# Blank lines are excluded; comments still count because they are part of the file.


def count_loc(text: str) -> int:
    return sum(1 for line in text.splitlines() if line.strip())


def should_ignore_dir(name: str) -> bool:
    return name in IGNORE_DIRS or name.startswith(".")


def scan_repository(root: Path) -> dict[str, Any]:
    files: list[dict[str, Any]] = []
    skipped_secrets = 0
    skipped_large = 0
    tree: dict[str, Any] = {"name": root.name, "path": "", "type": "directory", "children": []}
    dir_nodes: dict[str, dict[str, Any]] = {"": tree}

    all_paths = sorted(root.rglob("*"))
    if len(all_paths) > settings.max_files * 2:
        all_paths = all_paths[: settings.max_files * 2]

    for path in all_paths:
        rel = path.relative_to(root)
        parts = rel.parts
        if any(should_ignore_dir(part) for part in parts[:-1] if path.is_file() or path.is_dir()):
            continue
        if path.is_dir():
            if should_ignore_dir(path.name):
                continue
            parent_key = str(Path(*parts[:-1])) if len(parts) > 1 else ""
            if parent_key == ".":
                parent_key = ""
            node = {"name": path.name, "path": str(rel).replace("\\", "/"), "type": "directory", "children": []}
            dir_nodes[str(rel).replace("\\", "/")] = node
            parent = dir_nodes.get(parent_key, tree)
            parent["children"].append(node)
            continue

        if path.name.lower() in IGNORE_FILES or path.suffix.lower() in BINARY_EXTS:
            continue
        if is_secret_file(path):
            skipped_secrets += 1
            continue

        size = path.stat().st_size
        if size > settings.max_file_bytes:
            skipped_large += 1
            continue

        rel_posix = str(rel).replace("\\", "/")
        ext = path.suffix.lower()
        text = ""
        readable = ext in SOURCE_EXTS or ext in {".mjs", ".cjs"}
        if readable:
            try:
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                text = ""

        record = {
            "id": file_id_for(rel_posix),
            "name": path.name,
            "path": rel_posix,
            "extension": ext,
            "size_bytes": size,
            "lines_of_code": count_loc(text) if text else 0,
            "content": text if readable else "",
            "analyzed": ext in {".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"},
        }
        files.append(record)

        parent_key = str(Path(*parts[:-1])).replace("\\", "/") if len(parts) > 1 else ""
        if parent_key == ".":
            parent_key = ""
        parent = dir_nodes.get(parent_key, tree)
        parent["children"].append(
            {
                "name": path.name,
                "path": rel_posix,
                "type": "file",
                "id": record["id"],
                "extension": ext,
            }
        )

    warning = None
    if len(files) > settings.max_files:
        files = files[: settings.max_files]
        warning = f"Repository exceeds {settings.max_files} files. Analysis was truncated."

    return {
        "files": files,
        "tree": tree,
        "skipped_secrets": skipped_secrets,
        "skipped_large": skipped_large,
        "warning": warning,
    }
