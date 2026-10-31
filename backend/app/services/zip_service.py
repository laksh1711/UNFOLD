from __future__ import annotations

import shutil
import zipfile
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.analyzers.scanner import is_text_file, should_ignore_dir, should_ignore_file
from app.config import settings
from app.utils.filesystem import remove_tree
from app.utils.secrets import is_secret_file


def extract_zip(upload: UploadFile, dest: Path) -> int:
    dest.mkdir(parents=True, exist_ok=True)
    size = 0
    try:
        upload.file.seek(0)
        while chunk := upload.file.read(1024 * 1024):
            size += len(chunk)
            if size > settings.max_upload_bytes:
                raise HTTPException(413, f"Upload exceeds the {settings.max_upload_mb} MB limit.")
        if size == 0:
            raise HTTPException(400, "Empty upload.")

        upload.file.seek(0)
        with zipfile.ZipFile(upload.file) as archive:
            entries = archive.infolist()
            if len(entries) > settings.max_archive_entries:
                raise HTTPException(413, "Archive contains too many entries.")
            extracted_files = 0
            extracted_bytes = 0
            archive_has_files = False
            for info in entries:
                name = info.filename.replace("\\", "/")
                target = _safe_join(dest, name)
                if info.is_dir():
                    continue
                relative_path = Path(name)
                if name.startswith("__MACOSX/") or any(should_ignore_dir(part) for part in relative_path.parts[:-1]):
                    continue
                if relative_path.name.lower() != ".ds_store":
                    archive_has_files = True
                if (
                    should_ignore_file(relative_path)
                    or not is_text_file(relative_path)
                    or is_secret_file(relative_path)
                ):
                    continue
                if info.file_size > settings.max_file_bytes:
                    raise HTTPException(
                        413,
                        f"Source file {name} exceeds the {settings.max_file_size_mb} MB per-file limit.",
                    )
                if extracted_files >= settings.max_files:
                    raise HTTPException(413, f"Archive exceeds the {settings.max_files} file limit.")
                if extracted_bytes + info.file_size > settings.max_extracted_bytes:
                    raise HTTPException(
                        413,
                        f"Extracted repository exceeds the {settings.max_extracted_mb} MB size limit.",
                    )
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(info) as src, target.open("wb") as out:
                    copied = 0
                    binary = False
                    while True:
                        chunk = src.read(1024 * 256)
                        if not chunk:
                            break
                        copied += len(chunk)
                        if copied > settings.max_file_bytes:
                            target.unlink(missing_ok=True)
                            raise HTTPException(
                                413,
                                f"Source file {name} exceeds the {settings.max_file_size_mb} MB per-file limit.",
                            )
                        if b"\0" in chunk:
                            binary = True
                            break
                        if extracted_bytes + copied > settings.max_extracted_bytes:
                            raise HTTPException(
                                413,
                                f"Extracted repository exceeds the {settings.max_extracted_mb} MB size limit.",
                            )
                        out.write(chunk)
                if binary:
                    target.unlink(missing_ok=True)
                    continue
                extracted_files += 1
                extracted_bytes += copied
            if not extracted_files:
                if archive_has_files:
                    raise HTTPException(
                        400,
                        "Repository contains files, but no supported source or configuration text files were found.",
                    )
                raise HTTPException(400, "Repository archive is empty or contains no files outside ignored directories.")
    except HTTPException:
        remove_tree(dest)
        raise
    except zipfile.BadZipFile as exc:
        remove_tree(dest)
        raise HTTPException(400, "Invalid or corrupted ZIP archive.") from exc
    except (OSError, EOFError, NotImplementedError, RuntimeError) as exc:
        remove_tree(dest)
        raise HTTPException(400, "Unable to extract ZIP archive.") from exc
    upload.file.seek(0)
    _unwrap_single_root(dest)
    return extracted_files


def extract_sample(sample_dir: Path, dest: Path) -> None:
    if not sample_dir.exists():
        raise HTTPException(404, "Sample repository is not available.")
    if dest.exists():
        remove_tree(dest)
    shutil.copytree(
        sample_dir,
        dest,
        ignore=lambda _directory, names: {
            name for name in names if should_ignore_dir(name) or should_ignore_file(Path(name))
        },
    )


def _safe_join(root: Path, name: str) -> Path:
    normalized_name = name.replace("\\", "/")
    if normalized_name.startswith("/"):
        raise HTTPException(400, "ZIP contains an absolute path.")
    root_resolved = root.resolve()
    target = (root_resolved / normalized_name).resolve()
    try:
        target.relative_to(root_resolved)
    except ValueError as exc:
        raise HTTPException(400, "ZIP path traversal detected.") from exc
    if target == root_resolved:
        raise HTTPException(400, "ZIP path traversal detected.")
    return target


def _unwrap_single_root(dest: Path) -> Path:
    children = [child for child in dest.iterdir() if child.name not in {".DS_Store"}]
    if len(children) == 1 and children[0].is_dir():
        inner = children[0]
        for item in inner.iterdir():
            shutil.move(str(item), dest / item.name)
        inner.rmdir()
    return dest
