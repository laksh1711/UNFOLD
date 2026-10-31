from __future__ import annotations

import logging
import re
import shutil
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import HTTPException, UploadFile

from app.analyzers.scanner import BINARY_EXTS, IGNORE_FILES, SOURCE_EXTS, should_ignore_dir
from app.config import settings
from app.services.analysis_service import run_analysis
from app.services.zip_service import extract_zip
from app.store import store
from app.utils.secrets import is_secret_file


logger = logging.getLogger(__name__)
OWNER_PATTERN = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
REPOSITORY_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")
MAX_ARCHIVE_BYTES = settings.max_upload_bytes
SUPPORTED_EXTENSIONS = SOURCE_EXTS | {".mjs", ".cjs"}


class GitHubImportError(Exception):
    pass


def parse_github_url(value: str) -> tuple[str, str]:
    try:
        parsed = urlsplit(value.strip())
        parts = [part for part in parsed.path.split("/") if part]
        if (
            parsed.scheme != "https"
            or parsed.hostname != "github.com"
            or parsed.username
            or parsed.password
            or parsed.port
            or parsed.query
            or parsed.fragment
            or len(parts) != 2
        ):
            raise ValueError
        owner, repository = parts
        if repository.endswith(".git"):
            repository = repository[:-4]
        if (
            not OWNER_PATTERN.fullmatch(owner)
            or not REPOSITORY_PATTERN.fullmatch(repository)
            or repository in {".", ".."}
        ):
            raise ValueError
        return owner, repository
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail="Enter a public GitHub repository URL such as https://github.com/owner/repository.",
        ) from exc


class _GitHubRedirectHandler(urllib.request.HTTPRedirectHandler):
    allowed_hosts = {"codeload.github.com", "api.github.com"}

    def redirect_request(self, request, response, code, message, headers, new_url):
        destination = urlsplit(new_url)
        if (
            destination.scheme != "https"
            or destination.hostname not in self.allowed_hosts
            or destination.username
            or destination.password
            or destination.port
        ):
            raise GitHubImportError("GitHub redirected the archive request to an unexpected host.")
        return super().redirect_request(request, response, code, message, headers, new_url)


def import_github_repository(repository_id: str, owner: str, repository: str) -> None:
    repo = store.get(repository_id)
    if not repo:
        return
    extract_dir = Path(repo["extract_dir"])
    store.update(repository_id, status="analyzing", stage="fetching", error=None)
    try:
        with tempfile.SpooledTemporaryFile(max_size=1024 * 1024, mode="w+b") as archive:
            _download_archive(owner, repository, archive)
            archive.seek(0)
            store.update(repository_id, stage="extracting")
            extract_zip(
                UploadFile(filename=f"{repository}.zip", file=archive),
                extract_dir,
            )

        file_count, has_supported_files = _scan_for_supported_files(extract_dir)
        if not file_count:
            store.update(
                repository_id,
                status="failed",
                stage="failed",
                error="This GitHub repository is empty.",
            )
            shutil.rmtree(extract_dir.parent, ignore_errors=True)
            return
        if not has_supported_files:
            store.update(
                repository_id,
                status="failed",
                stage="failed",
                error="No supported files were found. CodeMap supports Python, JavaScript, TypeScript, JSON, CSS/SCSS, HTML, and Markdown.",
            )
            shutil.rmtree(extract_dir.parent, ignore_errors=True)
            return

        run_analysis(repository_id)
        result = store.get(repository_id)
        if result and result["status"] != "ready":
            shutil.rmtree(extract_dir.parent, ignore_errors=True)
            store.update(
                repository_id,
                status="failed",
                stage="failed",
                error="Could not analyze this GitHub repository. Check that it contains supported source files and try again.",
            )
    except GitHubImportError as exc:
        _fail_import(repository_id, extract_dir, str(exc))
    except HTTPException as exc:
        _fail_import(repository_id, extract_dir, str(exc.detail))
    except Exception:
        logger.exception("GitHub repository import failed for %s/%s", owner, repository)
        _fail_import(repository_id, extract_dir, "Could not fetch or analyze this GitHub repository.")


def _download_archive(owner: str, repository: str, destination) -> None:
    url = f"https://api.github.com/repos/{owner}/{repository}/zipball"
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "CodeMap-Repository-Analyzer",
        },
    )
    opener = urllib.request.build_opener(_GitHubRedirectHandler())
    try:
        with opener.open(request, timeout=30) as response:
            content_length = response.headers.get("Content-Length")
            if content_length and int(content_length) > MAX_ARCHIVE_BYTES:
                raise GitHubImportError(
                    f"GitHub archive exceeds the {settings.max_upload_mb} MB repository download limit."
                )
            total = 0
            while True:
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_ARCHIVE_BYTES:
                    raise GitHubImportError(
                        f"GitHub archive exceeds the {settings.max_upload_mb} MB repository download limit."
                    )
                destination.write(chunk)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise GitHubImportError(
                "GitHub repository not found or inaccessible. Check the URL and confirm the repository is public."
            ) from exc
        if exc.code == 403 and exc.headers.get("X-RateLimit-Remaining") == "0":
            raise GitHubImportError("GitHub API rate limit reached. Try again later.") from exc
        raise GitHubImportError(f"GitHub could not provide this repository archive (HTTP {exc.code}).") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise GitHubImportError("Could not reach GitHub to download this repository. Try again later.") from exc
    if destination.tell() == 0:
        raise GitHubImportError("GitHub returned an empty repository archive.")


def _scan_for_supported_files(root: Path) -> tuple[int, bool]:
    files = [
        path
        for path in root.rglob("*")
        if path.is_file()
        and not any(should_ignore_dir(part) for part in path.relative_to(root).parts[:-1])
        and path.name.lower() not in IGNORE_FILES
        and path.suffix.lower() not in BINARY_EXTS
        and not is_secret_file(path)
        and path.stat().st_size <= settings.max_file_bytes
    ]
    return len(files), any(path.suffix.lower() in SUPPORTED_EXTENSIONS for path in files)


def _fail_import(repository_id: str, extract_dir: Path, message: str) -> None:
    shutil.rmtree(extract_dir.parent, ignore_errors=True)
    store.update(repository_id, status="failed", stage="failed", error=message)
