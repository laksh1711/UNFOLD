from __future__ import annotations

import json
import logging
import os
import re
import tempfile
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

from fastapi import HTTPException, UploadFile

from app.analyzers.scanner import (
    SOURCE_EXTS,
    has_binary_prefix,
    is_text_file,
    should_ignore_dir,
    should_ignore_file,
)
from app.config import settings
from app.services.analysis_service import run_analysis
from app.services.zip_service import extract_zip
from app.store import store
from app.utils.filesystem import remove_tree
from app.utils.secrets import is_secret_file


logger = logging.getLogger(__name__)
OWNER_PATTERN = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$")
REPOSITORY_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")
SUPPORTED_EXTENSIONS = SOURCE_EXTS | {".mjs", ".cjs"}


class GitHubImportError(Exception):
    pass


@dataclass(frozen=True)
class GitHubRepositoryTarget:
    owner: str
    repository: str
    ref_path: tuple[str, ...] = ()


def parse_github_url(value: str) -> GitHubRepositoryTarget:
    try:
        parsed = urlsplit(value.strip())
        parts = [unquote(part) for part in parsed.path.split("/") if part]
        if (
            parsed.scheme != "https"
            or parsed.hostname != "github.com"
            or parsed.username
            or parsed.password
            or parsed.port
            or len(parts) < 2
        ):
            raise ValueError
        owner, repository = parts[:2]
        if repository.endswith(".git"):
            repository = repository[:-4]
        if (
            not OWNER_PATTERN.fullmatch(owner)
            or not REPOSITORY_PATTERN.fullmatch(repository)
            or repository in {".", ".."}
        ):
            raise ValueError
        route = parts[2:]
        ref_path: tuple[str, ...] = ()
        if route:
            if len(route) < 2 or route[0] not in {"tree", "blob"}:
                raise ValueError
            ref_path = tuple(route[1:])
            if any(part in {"", ".", ".."} for part in ref_path):
                raise ValueError
        return GitHubRepositoryTarget(owner, repository, ref_path)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=(
                "Enter a GitHub repository URL such as https://github.com/owner/repository, "
                "or a repository tree/file URL."
            ),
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


def import_github_repository(
    repository_id: str,
    owner: str,
    repository: str,
    ref_path: tuple[str, ...] = (),
) -> None:
    repo = store.get(repository_id)
    if not repo:
        return
    extract_dir = Path(repo["extract_dir"])
    store.update(repository_id, status="analyzing", stage="fetching", error=None)
    try:
        metadata = _get_repository_metadata(owner, repository)
        ref = metadata.get("default_branch")
        if ref_path:
            ref = _resolve_ref(owner, repository, ref_path)
        if not isinstance(ref, str) or not ref:
            raise GitHubImportError("GitHub did not report a default branch for this repository.")

        with tempfile.SpooledTemporaryFile(max_size=1024 * 1024, mode="w+b") as archive:
            _download_archive(owner, repository, ref, archive)
            archive.seek(0)
            store.update(repository_id, stage="extracting")
            extract_zip(
                UploadFile(filename=f"{repository}.zip", file=archive),
                extract_dir,
            )

        has_supported_files, has_files = _scan_for_supported_files(extract_dir)
        if not has_files:
            store.update(
                repository_id,
                status="failed",
                stage="failed",
                error="This GitHub repository is empty.",
            )
            remove_tree(extract_dir.parent)
            return
        if not has_supported_files:
            store.update(
                repository_id,
                status="failed",
                stage="failed",
                error="This repository contains files, but no supported source files were found. Unfold supports Python, JavaScript, TypeScript, JSON, CSS/SCSS, HTML, and Markdown.",
            )
            remove_tree(extract_dir.parent)
            return

        run_analysis(repository_id)
        result = store.get(repository_id)
        if result and result["status"] != "ready":
            remove_tree(extract_dir.parent)
            logger.warning(
                "GitHub repository analysis failed for %s/%s: %s",
                owner,
                repository,
                result.get("error") or "unknown analysis error",
            )
    except GitHubImportError as exc:
        logger.warning("GitHub import failed for %s/%s: %s", owner, repository, exc)
        _fail_import(repository_id, extract_dir, str(exc))
    except HTTPException as exc:
        logger.warning("GitHub import failed for %s/%s: %s", owner, repository, exc.detail)
        _fail_import(repository_id, extract_dir, str(exc.detail))
    except Exception:
        logger.exception("GitHub repository import failed for %s/%s", owner, repository)
        _fail_import(
            repository_id,
            extract_dir,
            "An unexpected error occurred while importing this GitHub repository. Try again later.",
        )


def _get_repository_metadata(owner: str, repository: str) -> dict:
    url = f"https://api.github.com/repos/{quote(owner)}/{quote(repository)}"
    metadata = _github_api_json(url)
    if metadata is None:
        raise GitHubImportError(
            "GitHub repository not found or private/inaccessible. Public repositories are supported."
        )
    return metadata


def _resolve_ref(owner: str, repository: str, ref_path: tuple[str, ...]) -> str:
    for size in range(len(ref_path), 0, -1):
        candidate = "/".join(ref_path[:size])
        url = (
            f"https://api.github.com/repos/{quote(owner)}/{quote(repository)}"
            f"/commits/{quote(candidate, safe='')}"
        )
        if _github_api_json(url, not_found_ok=True) is not None:
            return candidate
    raise GitHubImportError("The branch, tag, or commit in this GitHub URL was not found.")


def _github_api_json(url: str, not_found_ok: bool = False) -> dict | None:
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "Unfold-Repository-Analyzer",
            "X-GitHub-Api-Version": "2022-11-28",
        },
    )
    opener = urllib.request.build_opener(_GitHubRedirectHandler())
    try:
        with opener.open(request, timeout=settings.github_request_timeout_seconds) as response:
            payload = json.loads(response.read())
    except urllib.error.HTTPError as exc:
        error_body = _read_http_error(exc)
        if exc.code == 404:
            if not_found_ok:
                return None
            raise GitHubImportError(
                "GitHub repository not found or private/inaccessible. Public repositories are supported."
            ) from exc
        if exc.code in {403, 429} and (
            exc.code == 429 or exc.headers.get("X-RateLimit-Remaining") == "0" or "rate limit" in error_body
        ):
            raise GitHubImportError("GitHub API rate limit reached. Try again later.") from exc
        if exc.code == 401:
            raise GitHubImportError("GitHub denied access to this repository. Public repositories are supported.") from exc
        if exc.code == 403:
            raise GitHubImportError("GitHub denied access to this repository.") from exc
        if 500 <= exc.code <= 599:
            raise GitHubImportError(f"GitHub is temporarily unavailable (HTTP {exc.code}).") from exc
        raise GitHubImportError(f"GitHub rejected the repository request (HTTP {exc.code}).") from exc
    except TimeoutError as exc:
        raise GitHubImportError("The request to GitHub timed out. Try again later.") from exc
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError):
            raise GitHubImportError("The request to GitHub timed out. Try again later.") from exc
        raise GitHubImportError("Could not connect to GitHub. Check your connection and try again.") from exc
    except (OSError, ValueError) as exc:
        raise GitHubImportError("GitHub returned an invalid response. Try again later.") from exc
    if not isinstance(payload, dict):
        raise GitHubImportError("GitHub returned an invalid response.")
    return payload


def _download_archive(owner: str, repository: str, ref: str, destination) -> None:
    url = (
        f"https://api.github.com/repos/{quote(owner)}/{quote(repository)}"
        f"/zipball/{quote(ref, safe='')}"
    )
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "Unfold-Repository-Analyzer",
            "X-GitHub-Api-Version": "2022-11-28",
        },
    )
    opener = urllib.request.build_opener(_GitHubRedirectHandler())
    try:
        with opener.open(request, timeout=settings.github_request_timeout_seconds) as response:
            content_length = response.headers.get("Content-Length")
            if content_length and content_length.isdigit() and int(content_length) > settings.max_upload_bytes:
                raise GitHubImportError(
                    f"GitHub archive exceeds the {settings.max_upload_mb} MB repository download limit."
                )
            total = 0
            while True:
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > settings.max_upload_bytes:
                    raise GitHubImportError(
                        f"GitHub archive exceeds the {settings.max_upload_mb} MB repository download limit."
                    )
                destination.write(chunk)
    except urllib.error.HTTPError as exc:
        error_body = _read_http_error(exc)
        if exc.code == 404:
            raise GitHubImportError(
                "GitHub returned no archive for the selected branch. Confirm the repository is accessible."
            ) from exc
        if exc.code in {403, 429} and (
            exc.code == 429 or exc.headers.get("X-RateLimit-Remaining") == "0" or "rate limit" in error_body
        ):
            raise GitHubImportError("GitHub API rate limit reached. Try again later.") from exc
        if exc.code == 401:
            raise GitHubImportError("GitHub denied access to the repository archive.") from exc
        if 500 <= exc.code <= 599:
            raise GitHubImportError(f"GitHub is temporarily unavailable (HTTP {exc.code}).") from exc
        raise GitHubImportError(f"GitHub could not provide this repository archive (HTTP {exc.code}).") from exc
    except TimeoutError as exc:
        raise GitHubImportError("The GitHub archive download timed out. Try again later.") from exc
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, TimeoutError):
            raise GitHubImportError("The GitHub archive download timed out. Try again later.") from exc
        raise GitHubImportError("Could not connect to GitHub to download this repository.") from exc
    except OSError as exc:
        raise GitHubImportError("A network error interrupted the GitHub archive download.") from exc
    if destination.tell() == 0:
        raise GitHubImportError("GitHub returned an empty repository archive.")


def _read_http_error(error: urllib.error.HTTPError) -> str:
    try:
        return error.read().decode("utf-8", errors="replace").lower()
    finally:
        error.close()


def _scan_for_supported_files(root: Path) -> tuple[bool, bool]:
    file_count = 0
    has_supported_files = False
    has_files = False
    for current, dirnames, filenames in os.walk(root):
        dirnames[:] = [name for name in dirnames if not should_ignore_dir(name)]
        for filename in filenames:
            path = Path(current) / filename
            if filename.lower() != ".ds_store":
                has_files = True
            if should_ignore_file(path) or not is_text_file(path) or is_secret_file(path):
                continue
            if path.stat().st_size > settings.max_file_bytes or has_binary_prefix(path):
                continue
            file_count += 1
            if path.suffix.lower() in SUPPORTED_EXTENSIONS:
                has_supported_files = True
            if file_count > settings.max_files:
                raise GitHubImportError(f"Repository exceeds the {settings.max_files} file limit.")
    return has_supported_files, has_files


def _fail_import(repository_id: str, extract_dir: Path, message: str) -> None:
    try:
        remove_tree(extract_dir.parent)
    except OSError as exc:
        logger.exception("Could not clean failed GitHub import files for repository %s", repository_id)
        message = f"{message} Temporary files could not be fully removed: {exc}"
    store.update(repository_id, status="failed", stage="failed", error=message)
