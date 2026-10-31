from __future__ import annotations

import shutil
import zipfile
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.config import settings


SKIP_EXTRACT_EXTS = {".exe", ".dll", ".so", ".dylib", ".bin"}


def extract_zip(upload: UploadFile, dest: Path) -> int:
    dest.mkdir(parents=True, exist_ok=True)
    tmp_zip = dest.parent / f"{dest.name}.zip"
    size = 0
    with tmp_zip.open("wb") as handle:
        while True:
            chunk = upload.file.read(1024 * 1024)
            if not chunk:
                break
            size += len(chunk)
            if size > settings.max_upload_bytes:
                handle.close()
                tmp_zip.unlink(missing_ok=True)
                shutil.rmtree(dest, ignore_errors=True)
                raise HTTPException(413, f"Upload exceeds {settings.max_upload_mb} MB limit.")
            handle.write(chunk)

    if size == 0:
        tmp_zip.unlink(missing_ok=True)
        raise HTTPException(400, "Empty upload.")

    try:
        with zipfile.ZipFile(tmp_zip) as archive:
            if archive.testzip() is not None:
                raise HTTPException(400, "Corrupted ZIP archive.")
            names = archive.namelist()
            if len(names) > settings.max_files * 2:
                raise HTTPException(400, "Archive contains too many entries.")
            extracted = 0
            for info in archive.infolist():
                if info.is_dir():
                    continue
                name = info.filename.replace("\\", "/")
                if name.startswith("__MACOSX/") or name.endswith("/.DS_Store"):
                    continue
                if Path(name).suffix.lower() in SKIP_EXTRACT_EXTS:
                    continue
                target = _safe_join(dest, name)
                if info.file_size > settings.max_file_bytes:
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(info) as src, target.open("wb") as out:
                    copied = 0
                    while True:
                        chunk = src.read(1024 * 256)
                        if not chunk:
                            break
                        copied += len(chunk)
                        if copied > settings.max_file_bytes:
                            out.close()
                            target.unlink(missing_ok=True)
                            break
                        out.write(chunk)
                    else:
                        extracted += 1
                if extracted > settings.max_files:
                    break
    except HTTPException:
        shutil.rmtree(dest, ignore_errors=True)
        raise
    except zipfile.BadZipFile as exc:
        shutil.rmtree(dest, ignore_errors=True)
        raise HTTPException(400, "Invalid or corrupted ZIP archive.") from exc
    except OSError as exc:
        shutil.rmtree(dest, ignore_errors=True)
        raise HTTPException(400, "Unable to extract ZIP archive.") from exc
    finally:
        tmp_zip.unlink(missing_ok=True)

    root = _unwrap_single_root(dest)
    return len(list(root.rglob("*")))


def extract_sample(sample_dir: Path, dest: Path) -> None:
    if not sample_dir.exists():
        raise HTTPException(404, "Sample repository is not available.")
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(sample_dir, dest, ignore=shutil.ignore_patterns("node_modules", ".git", ".venv", "__pycache__"))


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
