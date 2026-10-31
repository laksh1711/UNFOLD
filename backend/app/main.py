from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routes.ai import router as ai_router
from app.routes.repositories import router as repo_router

app = FastAPI(title="CodeMap", version="0.1.0")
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
    return {
        "ok": True,
        "model": settings.gemma_model,
        "gemma_configured": bool(settings.gemini_api_key),
        "max_upload_mb": settings.max_upload_mb,
    }
