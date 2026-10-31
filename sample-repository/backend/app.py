from fastapi import FastAPI

from config import settings
from db.connection import db
from routes.auth import router as auth_router
from routes.tasks import router as task_router

app = FastAPI(title=settings.app_name)
app.include_router(auth_router)
app.include_router(task_router)


@app.get("/health")
def health():
    return {"ok": True, "tables": db.describe()}
