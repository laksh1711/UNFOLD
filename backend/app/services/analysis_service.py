from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.analyzers.graph_builder import build_analysis
from app.analyzers.scanner import scan_repository
from app.analyzers.syllabus import build_syllabus
from app.store import store
from app.utils.ids import new_id


def create_repository(name: str, extract_dir: Path, owner: str = "local", repo_id: str | None = None) -> dict[str, Any]:
    repo = {
        "id": repo_id or new_id(),
        "name": name,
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


def run_analysis(repo_id: str) -> None:
    repo = store.get(repo_id)
    if not repo:
        return
    try:
        root = Path(repo["extract_dir"])
        store.update(repo_id, stage="scanning")
        scanned = scan_repository(root)
        store.update(repo_id, stage="detecting_imports")
        analysis = build_analysis(scanned["files"], scanned["tree"])
        store.update(repo_id, stage="identifying_entry_points")
        store.update(repo_id, stage="building_graph")
        syllabus = build_syllabus(analysis)
        analysis["syllabus"] = syllabus
        languages = analysis.get("languages") or {}
        primary = max(languages, key=languages.get) if languages else "Unknown"
        warning = scanned.get("warning")
        store.update(
            repo_id,
            status="ready",
            stage="ready",
            analysis=analysis,
            file_count=len(analysis["files"]),
            analyzed_files=sum(1 for file in analysis["files"] if file.get("analyzed")),
            language=primary,
            warning=warning,
            skipped_secrets=scanned.get("skipped_secrets", 0),
            skipped_large=scanned.get("skipped_large", 0),
        )
    except Exception as exc:  # noqa: BLE001 - surface analysis failures to the client
        store.update(repo_id, status="failed", stage="failed", error=str(exc))


def get_analysis(repo_id: str) -> dict[str, Any]:
    repo = store.get(repo_id)
    if not repo or not repo.get("analysis"):
        return {}
    return repo["analysis"]
