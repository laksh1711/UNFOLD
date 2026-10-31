from __future__ import annotations

import os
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
    ".turbo",
    ".cache",
    "out",
    "target",
    "tmp",
    "temp",
    "logs",
    "bower_components",
    "site-packages",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".gradle",
    ".terraform",
    ".serverless",
    ".parcel-cache",
    ".angular",
    ".svelte-kit",
    ".nuxt",
    ".output",
}

IGNORE_FILES = {
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "poetry.lock",
    "uv.lock",
    ".ds_store",
    ".coverage",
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
    ".pyc",
    ".pyo",
    ".pyd",
    ".class",
    ".o",
    ".obj",
    ".a",
    ".lib",
    ".wasm",
    ".jar",
    ".war",
    ".ear",
    ".map",
    ".psd",
    ".ai",
    ".sketch",
    ".mp3",
    ".wav",
    ".ogg",
    ".flac",
    ".mov",
    ".avi",
    ".mkv",
    ".webm",
    ".tar",
    ".tgz",
    ".7z",
    ".rar",
    ".sqlite",
    ".db",
}

TEXT_EXTS = SOURCE_EXTS | {
    ".mjs",
    ".cjs",
    ".c",
    ".cc",
    ".cpp",
    ".cs",
    ".go",
    ".h",
    ".hpp",
    ".java",
    ".kt",
    ".php",
    ".rb",
    ".rs",
    ".swift",
    ".vue",
    ".svelte",
    ".mdx",
    ".txt",
    ".sh",
    ".sql",
    ".xml",
    ".yml",
    ".yaml",
    ".toml",
    ".ini",
    ".cfg",
    ".conf",
    ".env",
    ".properties",
    ".gradle",
}

TEXT_FILENAMES = {
    "dockerfile",
    "makefile",
    "justfile",
    "procfile",
    "gemfile",
    "rakefile",
    "cmakelists.txt",
    ".dockerignore",
    ".gitignore",
    ".npmrc",
    ".nvmrc",
    ".python-version",
}

GENERATED_SUFFIXES = (".min.js", ".min.css", ".generated.py", ".generated.ts", ".generated.js")

def should_ignore_dir(name: str) -> bool:
    return name.lower() in IGNORE_DIRS


def should_ignore_file(path: Path) -> bool:
    name = path.name.lower()
    if name in IGNORE_FILES or path.suffix.lower() in BINARY_EXTS:
        return True
    return name.endswith(GENERATED_SUFFIXES) or name.endswith("_pb2.py")


def is_text_file(path: Path) -> bool:
    return path.suffix.lower() in TEXT_EXTS or path.name.lower() in TEXT_FILENAMES


def has_binary_prefix(path: Path) -> bool:
    with path.open("rb") as source:
        return b"\0" in source.read(8192)


def _raise_walk_error(error: OSError) -> None:
    raise error


def scan_repository(root: Path) -> dict[str, Any]:
    files: list[dict[str, Any]] = []
    skipped_secrets = 0
    skipped_large = 0
    tree: dict[str, Any] = {"name": root.name, "path": "", "type": "directory", "children": []}
    dir_nodes: dict[str, dict[str, Any]] = {"": tree}

    truncated = False
    for current, dirnames, filenames in os.walk(root, onerror=_raise_walk_error):
        current_path = Path(current)
        dirnames[:] = sorted(name for name in dirnames if not should_ignore_dir(name))
        for dirname in dirnames:
            path = current_path / dirname
            rel = path.relative_to(root)
            rel_posix = rel.as_posix()
            parent_key = rel.parent.as_posix()
            node = {"name": dirname, "path": rel_posix, "type": "directory", "children": []}
            dir_nodes[rel_posix] = node
            dir_nodes.get("" if parent_key == "." else parent_key, tree)["children"].append(node)

        for filename in sorted(filenames):
            path = current_path / filename
            if should_ignore_file(path):
                continue
            if is_secret_file(path):
                skipped_secrets += 1
                continue
            size = path.stat().st_size
            if size > settings.max_file_bytes:
                skipped_large += 1
                continue
            if not is_text_file(path) or has_binary_prefix(path):
                continue
            if len(files) >= settings.max_files:
                truncated = True
                break

            rel_posix = path.relative_to(root).as_posix()
            ext = path.suffix.lower()
            lines_of_code = 0
            with path.open("r", encoding="utf-8", errors="replace") as source:
                lines_of_code = sum(1 for line in source if line.strip())

            record = {
                "id": file_id_for(rel_posix),
                "name": path.name,
                "path": rel_posix,
                "extension": ext,
                "size_bytes": size,
                "lines_of_code": lines_of_code,
                "analyzed": ext in {".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"},
            }
            files.append(record)

            parent_key = path.parent.relative_to(root).as_posix()
            parent = dir_nodes.get("" if parent_key == "." else parent_key, tree)
            parent["children"].append(
                {
                    "name": path.name,
                    "path": rel_posix,
                    "type": "file",
                    "id": record["id"],
                    "extension": ext,
                }
            )
        if truncated:
            break

    warning = f"Repository exceeds {settings.max_files} files. Analysis was truncated." if truncated else None

    return {
        "files": files,
        "tree": tree,
        "skipped_secrets": skipped_secrets,
        "skipped_large": skipped_large,
        "warning": warning,
    }
