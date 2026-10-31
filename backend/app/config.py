from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    gemini_api_key: str = ""
    gemma_model: str = "gemma-4-26b-a4b-it"
    max_upload_mb: int = 50
    max_files: int = 5000
    max_file_size_mb: int = 2
    max_extracted_mb: int = 500
    cors_origins: str = "http://localhost:5173"
    host: str = "127.0.0.1"
    port: int = 8000
    storage_dir: Path = ROOT_DIR / "storage"
    sample_dir: Path = ROOT_DIR.parent / "sample-repository"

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
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]


settings = Settings()
settings.storage_dir.mkdir(parents=True, exist_ok=True)
