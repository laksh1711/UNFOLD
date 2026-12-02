from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from threading import BoundedSemaphore
from typing import Any

from app.analyzers.graph_builder import build_analysis
from app.analyzers.scanner import scan_repository
from app.analyzers.syllabus import build_syllabus
from app.config import settings
from app.services.blob_storage import delete_blob_paths, upload_repository_sources
from app.store import store
from app.utils.ids import new_id
from app.utils.filesystem import remove_tree


_analysis_slots = BoundedSemaphore(max(1, settings.max_concurrent_analyses))
logger = logging.getLogger(__name__)


def create_repository(name: str, extract_dir: Path, owner: str = "local", repo_id: str | None = None, account_id: str | None = None) -> dict[str, Any]:
    repo = {
        "id": repo_id or new_id(),
        "name": name,
        "account_id": account_id,
        "owner": owner,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "status": "uploaded",
        "stage": "uploaded",
        "error": None,
        "extract_dir": str(extract_dir),
        "analysis": None,
        "summaries": {},
        "repo_summary": None,
        "chat": [],
        "explored": [],
        "syllabus_progress": {},
        "file_count": 0,
        "analyzed_files": 0,
        "language": None,
        "warning": None,
    }
    store.create(repo)
    return repo


def package_counts(nodes: list[dict]) -> dict[str, int]:
    manifests = {"package.json", "pyproject.toml", "Cargo.toml", "go.mod", "pom.xml"}
    roots = {n["data"]["path"].rpartition("/")[0] for n in nodes if n["data"]["name"] in manifests}
    counts: dict[str, int] = {}
    directory_groups: dict[str, str] = {}
    for node in nodes:
        directory = node["data"]["path"].rpartition("/")[0]
        if directory not in directory_groups:
            root = directory
            while root and root not in roots:
                root = root.rpartition("/")[0]
            directory_groups[directory] = root or directory.partition("/")[0] or "."
        group = directory_groups[directory]
        counts[group] = counts.get(group, 0) + 1
    return counts


def run_analysis(repo_id: str) -> None:
    with _analysis_slots:
        repo = store.get(repo_id)
        if not repo:
            return
        root = Path(repo["extract_dir"])
        try:
            store.update(repo_id, stage="scanning")
            scanned = scan_repository(root)
            store.update(repo_id, stage="detecting_imports")
            analysis = build_analysis(scanned["files"], scanned["tree"], root)
            store.update(
                repo_id,
                stage="preparing_sources",
                analyzed_files=sum(1 for file in analysis["files"] if file.get("analyzed")),
                package_counts=package_counts(analysis["graph"]["nodes"]),
                graph_version=new_id(),
                analysis={"graph": analysis["graph"], "overview": analysis["overview"], "symbol_graph": analysis["symbol_graph"]},
            )
            syllabus = build_syllabus(analysis)
            analysis["syllabus"] = syllabus
            languages = analysis.get("languages") or {}
            primary = max(languages, key=languages.get) if languages else "Unknown"
            warning = scanned.get("warning")
            previous_shards = set((repo.get("source_shards") or {}).values())
            source_shards = upload_repository_sources(root, analysis["files"], repo_id)
            store.update(
                repo_id,
                status="ready",
                repo_summary=None,
                stage="ready",
                analysis=analysis,
                file_count=len(analysis["files"]),
                analyzed_files=sum(1 for file in analysis["files"] if file.get("analyzed")),
                language=primary,
                warning=warning,
                skipped_secrets=scanned.get("skipped_secrets", 0),
                skipped_large=scanned.get("skipped_large", 0),
                source_shards=source_shards,
            )
            obsolete_shards = previous_shards - set(source_shards.values())
            if obsolete_shards:
                delete_blob_paths(obsolete_shards)
            if settings.is_vercel:
                try:
                    remove_tree(root.parent)
                except OSError:
                    logger.warning("Could not remove temporary source files for repository %s", repo_id)
        except Exception:  # noqa: BLE001 - surface analysis failures to the client
            logger.exception("Repository analysis failed for repository %s", repo_id)
            error = "Static analysis failed. Check the backend logs for details."
            try:
                remove_tree(root.parent)
            except OSError:
                logger.exception("Could not clean failed analysis files for repository %s", repo_id)
            store.update(repo_id, status="failed", stage="failed", error=error)


def get_analysis(repo_id: str) -> dict[str, Any]:
    repo = store.get(repo_id)
    if not repo or not repo.get("analysis"):
        return {}
    return repo["analysis"]
