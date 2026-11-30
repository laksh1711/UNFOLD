from pathlib import Path
import os
import tempfile

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[1]


def _default_storage_dir() -> Path:
    if os.getenv("VERCEL") or os.getenv("VERCEL_ENV"):
        return Path(tempfile.gettempdir()) / "unfold-storage"
    return ROOT_DIR / "storage"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_origin: str = "http://localhost:5173"
    oauth_api_origin: str = ""
    google_client_id: str = ""
    google_client_secret: str = ""
    github_client_id: str = ""
    github_client_secret: str = ""
    gemini_api_key: str = ""
    gemma_model: str = "gemma-4-26b-a4b-it"
    gemma_request_timeout_seconds: int = 60
    max_upload_mb: int = 200
    max_files: int = 15000
    max_file_size_mb: int = 20
    max_extracted_mb: int = 500
    github_request_timeout_seconds: int = 120
    max_concurrent_analyses: int = 1
    database_url: str = ""
    database_pool_max_size: int = 1
    cors_origins: str = "http://localhost:5173"
    host: str = "127.0.0.1"
    port: int = 8000
    storage_dir: Path = _default_storage_dir()
    sample_dir: Path = ROOT_DIR / "sample-repository"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def max_file_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024

    @property
    def max_extracted_bytes(self) -> int:
        return self.max_extracted_mb * 1024 * 1024

    @property
    def max_request_body_bytes(self) -> int:
        return self.max_upload_bytes + 1024 * 1024

    @property
    def max_archive_entries(self) -> int:
        return self.max_files * 3

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def is_vercel(self) -> bool:
        return bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))


settings = Settings()
settings.storage_dir.mkdir(parents=True, exist_ok=True)
