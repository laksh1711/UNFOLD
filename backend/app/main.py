import logging
from contextlib import asynccontextmanager
from threading import Thread

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.middleware import UploadBodySizeLimitMiddleware
from app.services.analysis_service import run_analysis
from app.routes.auth import router as auth_router
from app.sessions import check_origin, session
from app.routes.ai import router as ai_router
from app.routes.repositories import router as repo_router
from app.store import store

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    resumed, interrupted = store.recover_local()
    for repo_id in interrupted:
        logger.warning("Repository import %s was interrupted before source extraction finished", repo_id)
    for repo_id in resumed:
        Thread(
            target=run_analysis,
            args=(repo_id,),
            name=f"resume-analysis-{repo_id}",
            daemon=True,
        ).start()
    yield


app = FastAPI(title="Unfold", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    UploadBodySizeLimitMiddleware,
    max_body_bytes=settings.max_request_body_bytes,
    max_upload_mb=settings.max_upload_mb,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def check_repository_access(request: Request, response: Response, user=Depends(session)):
    response.headers["Cache-Control"] = "private, no-store"
    if request.headers.get("x-unfold-workspace") == "account" and not user:
        raise HTTPException(401, "Your session expired. Sign in again before importing a repository.")
    repo_id = request.path_params.get("repository_id")
    if repo_id and not store.visible(repo_id, user["account"] if user else None):
        raise HTTPException(404, "Repository not found.")


guards = [Depends(check_origin), Depends(check_repository_access)]
app.include_router(repo_router, dependencies=guards)
app.include_router(ai_router, dependencies=guards)
app.include_router(auth_router)


@app.get("/health", include_in_schema=False)
@app.get("/api/health")
async def health():
    try:
        store.health()
    except Exception as exc:
        raise HTTPException(503, "Repository database is unavailable or has not been migrated.") from exc
    return {
        "ok": True,
        "model": settings.gemma_model,
        "gemma_configured": bool(settings.gemini_api_key),
        "max_upload_mb": settings.max_upload_mb,
        "max_file_size_mb": settings.max_file_size_mb,
        "max_files": settings.max_files,
        "persistence": "postgresql" if settings.database_url else "sqlite",
    }
