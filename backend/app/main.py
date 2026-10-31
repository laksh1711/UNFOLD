from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.middleware import UploadBodySizeLimitMiddleware
from app.routes.ai import router as ai_router
from app.routes.repositories import router as repo_router
from app.store import store

app = FastAPI(title="Unfold", version="0.1.0")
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
app.include_router(repo_router)
app.include_router(ai_router)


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
        "persistence": "postgresql" if settings.database_url else "local-only",
    }
