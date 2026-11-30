from __future__ import annotations

import json
import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from app.ai.context import SYSTEM_RULES, architecture_brief, retrieve_context
from app.ai.gemma import generate, stream_error_message, stream_generate
from app.config import settings
from app.models.schemas import ChatRequest
from app.services.repository_files import read_repository_text
from app.store import store
from app.utils.secrets import contains_secret_pattern, redact


router = APIRouter(prefix="/api/repositories", tags=["ai"])
logger = logging.getLogger(__name__)
FILE_SUMMARY_MAX_SOURCE_BYTES = 16_000
FILE_SUMMARY_SOURCE_CHARS = 4_000


@router.post("/{repository_id}/summarize")
async def summarize_repo(repository_id: str, stream: bool = False):
    repo = _ready(repository_id)
    if repo.get("repo_summary") and not stream:
        return {"summary": repo["repo_summary"], "cached": True, "model": settings.gemma_model}
    analysis = repo["analysis"]
    prompt = (
        f"{SYSTEM_RULES}\n\nWrite a concise architecture overview of this repository.\n"
        "Cover purpose, technologies, important modules, likely entry points, and major internal relationships.\n"
        "Use only this context:\n\n"
        f"{architecture_brief(analysis)}"
    )
    if stream:
        def events():
            try:
                cached = repo.get("repo_summary")
                chunks = []
                for chunk in ([cached] if cached else stream_generate(prompt)):
                    chunks.append(chunk)
                    yield json.dumps({"text": chunk}) + "\n"
                if not cached:
                    store.update(repository_id, repo_summary="".join(chunks))
                yield json.dumps({"done": True}) + "\n"
            except Exception as exc:
                yield json.dumps({"error": stream_error_message(exc)}) + "\n"

        return StreamingResponse(events(), media_type="application/x-ndjson")

    text = generate(prompt)
    store.update(repository_id, repo_summary=text, stage="ready")
    return {"summary": text, "cached": False, "model": settings.gemma_model}


@router.post("/{repository_id}/files/{file_id}/summarize")
async def summarize_file(repository_id: str, file_id: str):
    logger.info(
        "File summary generation requested",
        extra={"repository_id": repository_id, "file_id": file_id, "model": settings.gemma_model},
    )
    repo = _ready(repository_id)
    summaries = dict(repo.get("summaries") or {})
    if file_id in summaries:
        return {"summary": summaries[file_id], "cached": True, "model": settings.gemma_model}
    analysis = repo["analysis"]
    raw = next((item for item in analysis["raw_files"] if item["id"] == file_id), None)
    public = next((item for item in analysis["files"] if item["id"] == file_id), None)
    if not raw or not public:
        raise HTTPException(404, "File not found.")
    try:
        content = read_repository_text(
            Path(repo["extract_dir"]),
            public["path"],
            max_bytes=FILE_SUMMARY_MAX_SOURCE_BYTES,
        )
    except (OSError, ValueError) as exc:
        logger.exception(
            "Could not read source for file summary",
            extra={"repository_id": repository_id, "file_id": file_id, "model": settings.gemma_model},
        )
        if isinstance(exc, FileNotFoundError):
            raise HTTPException(404, "Repository source file is unavailable.") from exc
        raise HTTPException(500, "Repository source file could not be read.") from exc
    if not content.strip():
        logger.warning(
            "File summary source is empty",
            extra={"repository_id": repository_id, "file_id": file_id, "model": settings.gemma_model},
        )
        raise HTTPException(422, "This file has no readable source content to summarize.")
    if contains_secret_pattern(content):
        content = redact(content)
    try:
        context = retrieve_context(
            analysis,
            public["path"],
            selected_file_id=file_id,
            limit=5,
            repository_root=Path(repo["extract_dir"]),
        )
    except Exception as exc:
        logger.exception(
            "Could not prepare file summary context",
            extra={"repository_id": repository_id, "file_id": file_id, "model": settings.gemma_model},
        )
        raise HTTPException(500, "Repository context could not be prepared.") from exc
    prompt = (
        f"{SYSTEM_RULES}\n\nSummarize this file for a developer exploring the repository.\n"
        "Explain its responsibilities, important symbols, imports, and who depends on it.\n"
        f"File: {public['path']}\nCategory: {public['category']}\n"
        f"Exports: {public.get('exports')}\nInternal imports: {public.get('internal_dependencies')}\n"
        f"Dependents: {public.get('dependents')}\n\n"
        f"Source excerpt (limited to {FILE_SUMMARY_SOURCE_CHARS} characters):\n"
        f"{content[:FILE_SUMMARY_SOURCE_CHARS]}\n\n"
        f"Related files:\n{json.dumps([{k: v for k, v in item.items() if k != 'snippet'} | {'snippet': item['snippet'][:1200]} for item in context], indent=2)}"
    )
    try:
        text = generate(prompt)
    except HTTPException as exc:
        logger.warning(
            "File summary generation failed",
            extra={
                "repository_id": repository_id,
                "file_id": file_id,
                "model": settings.gemma_model,
                "status_code": exc.status_code,
            },
        )
        raise
    except Exception as exc:
        logger.exception(
            "Unexpected file summary generation failure",
            extra={"repository_id": repository_id, "file_id": file_id, "model": settings.gemma_model},
        )
        raise HTTPException(502, "Gemma could not generate a summary. Please retry.") from exc
    summaries[file_id] = text
    try:
        store.update(repository_id, summaries=summaries)
    except Exception as exc:
        logger.exception(
            "Could not save generated file summary",
            extra={"repository_id": repository_id, "file_id": file_id, "model": settings.gemma_model},
        )
        raise HTTPException(500, "The summary was generated but could not be saved. Please retry.") from exc
    return {"summary": text, "cached": False, "model": settings.gemma_model}


@router.post("/{repository_id}/chat")
async def chat(repository_id: str, payload: ChatRequest):
    repo = _ready(repository_id)
    analysis = repo["analysis"]
    snippets = retrieve_context(
        analysis,
        payload.message,
        payload.selected_file_id,
        repository_root=Path(repo["extract_dir"]),
    )
    history = payload.history[-8:]
    history_text = "\n".join(f"{msg.role}: {msg.content}" for msg in history)
    selected = ""
    if payload.selected_file_id:
        public = next((item for item in analysis["files"] if item["id"] == payload.selected_file_id), None)
        if public:
            selected = f"Currently selected file: {public['path']}\n"
    prompt = (
        f"{SYSTEM_RULES}\n\nArchitecture brief:\n{architecture_brief(analysis)}\n\n"
        f"{selected}Retrieved file context:\n"
        f"{json.dumps(snippets, indent=2)}\n\n"
        f"Conversation:\n{history_text}\nuser: {payload.message}\nassistant:"
    )

    def event_stream():
        full = []
        yield f"data: {json.dumps({'status': 'started'})}\n\n"
        try:
            for chunk in stream_generate(prompt):
                full.append(chunk)
                yield f"data: {json.dumps({'text': chunk})}\n\n"
            answer = "".join(full)
            chat_log = list(repo.get("chat") or [])
            chat_log.append({"role": "user", "content": payload.message})
            chat_log.append({"role": "assistant", "content": answer})
            store.update(repository_id, chat=chat_log[-40:])
            yield f"data: {json.dumps({'done': True, 'model': settings.gemma_model})}\n\n"
        except HTTPException as exc:
            yield f"data: {json.dumps({'error': exc.detail})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': stream_error_message(exc)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.post("/{repository_id}/impact/explain")
async def impact_explain(repository_id: str, payload: ChatRequest):
    repo = _ready(repository_id)
    analysis = repo["analysis"]
    file_id = payload.selected_file_id
    if not file_id:
        raise HTTPException(400, "selected_file_id is required.")
    public = next((item for item in analysis["files"] if item["id"] == file_id), None)
    if not public:
        raise HTTPException(404, "File not found.")
    inbound = analysis.get("inbound") or {}
    outbound = analysis.get("outbound") or {}
    by_id = {item["id"]: item["path"] for item in analysis["files"]}
    prompt = (
        f"{SYSTEM_RULES}\n\nExplain change impact if {public['path']} is modified.\n"
        "Separate direct dependents from possible indirect impact.\n"
        "Do not claim this is a runtime call graph.\n"
        f"Direct dependents: {[by_id.get(i) for i in inbound.get(file_id, [])]}\n"
        f"Direct dependencies: {[by_id.get(i) for i in outbound.get(file_id, [])]}\n"
        f"Question: {payload.message}"
    )
    return {"summary": generate(prompt), "model": settings.gemma_model}


def _ready(repository_id: str) -> dict:
    repo = store.get(repository_id)
    if not repo:
        raise HTTPException(404, "Repository not found.")
    if repo["status"] != "ready" or not repo.get("analysis"):
        raise HTTPException(409, "Repository analysis is not ready.")
    return repo
