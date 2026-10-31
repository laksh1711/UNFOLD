from pathlib import Path


class Settings:
    app_name = "HelixBoard"
    secret_key = "demo-secret-not-for-production"
    database_url = "memory://helixboard"
    token_ttl_minutes = 120
    root = Path(__file__).resolve().parent


settings = Settings()
