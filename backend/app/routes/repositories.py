from __future__ import annotations

import shutil
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, UploadFile

from app.config import settings
from app.models.schemas import GitHubImportRequest, ImpactRequest
from app.services.analysis_service import create_repository, get_analysis, run_analysis
from app.services.github_service import import_github_repository, parse_github_url
from app.services.zip_service import extract_sample, extract_zip
from app.store import store
from app.utils.ids import new_id
from app.utils.secrets import contains_secret_pattern, is_secret_file, redact


router = APIRouter(prefix="/api/repositories", tags=["repositories"])

STAGE_LABELS = {
    "uploaded": "Waiting to analyze",
    "fetching": "Fetching GitHub repository",
    "extracting": "Extracting files",
    "scanning": "Scanning directory structure",
    "detecting_imports": "Detecting imports and dependencies",
    "identifying_entry_points": "Identifying entry points",
    "building_graph": "Building architecture graph",
    "generating_summaries": "Generating AI summaries",
    "ready": "Ready",
    "failed": "Failed",
}


@router.post("/upload")
async def upload_repository(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
):
    filename = file.filename or "repository.zip"
    if not filename.lower().endswith(".zip"):
        raise HTTPException(400, "Only ZIP archives are accepted.")
    repo_id = new_id()
    extract_dir = settings.storage_dir / repo_id / "extracted"
    extract_dir.parent.mkdir(parents=True, exist_ok=True)
    extract_zip(file, extract_dir)
    name = Path(filename).stem
    repo = create_repository(name=name, extract_dir=extract_dir, repo_id=repo_id)
    background_tasks.add_task(run_analysis, repo["id"])
    public = store.public(repo["id"])
    public["stage_label"] = STAGE_LABELS.get(public.get("stage") or "", public.get("stage"))
    return public


@router.post("/import-github")
async def import_from_github(
    payload: GitHubImportRequest,
    background_tasks: BackgroundTasks,
):
    owner, repository = parse_github_url(payload.url)
    repo_id = new_id()
    extract_dir = settings.storage_dir / repo_id / "extracted"
    repo = create_repository(
        name=repository,
        owner=owner,
        extract_dir=extract_dir,
        repo_id=repo_id,
    )
    store.update(repo_id, status="analyzing", stage="fetching")
    background_tasks.add_task(import_github_repository, repo_id, owner, repository)
    public = store.public(repo_id)
    public["stage_label"] = STAGE_LABELS["fetching"]
    return public


@router.post("/sample")
async def load_sample(background_tasks: BackgroundTasks):
    repo_id = new_id()
    extract_dir = settings.storage_dir / repo_id / "extracted"
    extract_sample(settings.sample_dir, extract_dir)
    repo = create_repository(name="HelixBoard", extract_dir=extract_dir, owner="codemap-demo", repo_id=repo_id)
    background_tasks.add_task(run_analysis, repo["id"])
    public = store.public(repo["id"])
    public["stage_label"] = STAGE_LABELS.get(public.get("stage") or "")
    return public


@router.get("")
async def list_repositories():
    repos = store.list()
    for repo in repos:
        repo["stage_label"] = STAGE_LABELS.get(repo.get("stage") or "", repo.get("stage"))
    return repos


@router.get("/{repository_id}")
async def get_repository(repository_id: str):
    repo = store.public(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    repo["stage_label"] = STAGE_LABELS.get(repo.get("stage") or "", repo.get("stage"))
    return repo


@router.delete("/{repository_id}")
async def delete_repository(repository_id: str):
    repo = store.get(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    extract = Path(repo["extract_dir"]).parent
    shutil.rmtree(extract, ignore_errors=True)
    store.delete(repository_id)
    return {"ok": True}


@router.post("/{repository_id}/analyze")
async def reanalyze(repository_id: str, background_tasks: BackgroundTasks):
    repo = store.get(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    if not Path(repo["extract_dir"]).is_dir():
        raise HTTPException(409, "Repository source files are unavailable. Import or upload the repository again.")
    store.update(repository_id, status="analyzing", stage="scanning", error=None)
    background_tasks.add_task(run_analysis, repository_id)
    return store.public(repository_id)


@router.get("/{repository_id}/analysis")
async def analysis(repository_id: str):
    _require_ready(repository_id)
    data = get_analysis(repository_id)
    return {
        "entry_points": data.get("entry_points"),
        "categories": data.get("categories"),
        "languages": data.get("languages"),
        "frameworks": data.get("frameworks"),
        "libraries": data.get("libraries"),
        "syllabus": data.get("syllabus"),
        "stats": data.get("graph", {}).get("stats"),
        "file_count": len(data.get("files") or []),
        "repo_summary": store.get(repository_id).get("repo_summary"),
    }


@router.get("/{repository_id}/graph")
async def graph(repository_id: str, mode: str = "files"):
    data = _require_ready(repository_id)
    if mode == "overview":
        return data["overview"]
    return data["graph"]


@router.get("/{repository_id}/files")
async def files(repository_id: str):
    data = _require_ready(repository_id)
    return {"tree": data["tree"], "files": data["files"]}


@router.get("/{repository_id}/files/{file_id}")
async def file_detail(repository_id: str, file_id: str):
    data = _require_ready(repository_id)
    public = next((item for item in data["files"] if item["id"] == file_id), None)
    raw = next((item for item in data["raw_files"] if item["id"] == file_id), None)
    if not public or not raw:
        raise HTTPException(404, "File not found.")
    content = raw.get("content") or ""
    path = Path(raw["path"])
    if is_secret_file(path) or contains_secret_pattern(content):
        content = redact(content)
        if is_secret_file(path):
            content = "[redacted: potential secret-bearing file]"
    repo = store.get(repository_id)
    summary = (repo.get("summaries") or {}).get(file_id)
    return {**public, "content": content, "summary": summary}


@router.post("/{repository_id}/impact")
async def impact(repository_id: str, payload: ImpactRequest):
    data = _require_ready(repository_id)
    file_id = payload.file_id
    public = next((item for item in data["files"] if item["id"] == file_id), None)
    if not public:
        raise HTTPException(404, "File not found.")
    inbound = data.get("inbound") or {}
    outbound = data.get("outbound") or {}
    by_id = {item["id"]: item for item in data["files"]}

    def paths(ids: list[str]) -> list[dict]:
        result = []
        for fid in ids:
            item = by_id.get(fid)
            if item:
                result.append({"id": item["id"], "path": item["path"], "name": item["name"], "category": item["category"]})
        return result

    direct_dependents = inbound.get(file_id, [])
    indirect: set[str] = set()
    stack = list(direct_dependents)
    seen = set(direct_dependents)
    while stack:
        current = stack.pop()
        for parent in inbound.get(current, []):
            if parent not in seen and parent != file_id:
                seen.add(parent)
                indirect.add(parent)
                stack.append(parent)
    return {
        "file": public,
        "direct_dependents": paths(direct_dependents),
        "indirect_dependents": paths(sorted(indirect)),
        "direct_dependencies": paths(outbound.get(file_id, [])),
        "note": "Direct dependents import this file. Indirect dependents are files that import those dependents. This is static import impact, not a runtime call graph.",
    }


@router.get("/{repository_id}/syllabus")
async def syllabus(repository_id: str):
    data = _require_ready(repository_id)
    repo = store.get(repository_id)
    progress = repo.get("syllabus_progress") or {}
    sections = []
    for section in data.get("syllabus") or []:
        sections.append({**section, "completed": bool(progress.get(section["id"]))})
    return {"sections": sections}


@router.post("/{repository_id}/syllabus/{section_id}/toggle")
async def toggle_syllabus(repository_id: str, section_id: str):
    repo = store.get(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    progress = dict(repo.get("syllabus_progress") or {})
    progress[section_id] = not progress.get(section_id, False)
    store.update(repository_id, syllabus_progress=progress)
    return {"id": section_id, "completed": progress[section_id]}


def _require_ready(repository_id: str) -> dict:
    repo = store.get(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    if repo["status"] != "ready" or not repo.get("analysis"):
        raise HTTPException(409, f"Repository is not ready ({repo.get('stage')}).")
    return repo["analysis"]
