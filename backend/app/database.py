from __future__ import annotations

from threading import Lock
from typing import Any

from app.config import settings


_pool: Any = None
_pool_lock = Lock()


def get_pool():
    if not settings.database_url:
        if settings.is_vercel:
            raise RuntimeError("DATABASE_URL must be configured for Vercel deployments.")
        return None

    global _pool
    if _pool is None:
        with _pool_lock:
            if _pool is None:
                from psycopg_pool import ConnectionPool

                _pool = ConnectionPool(
                    conninfo=settings.database_url,
                    min_size=0,
                    max_size=max(1, settings.database_pool_max_size),
                    timeout=5,
                    kwargs={"connect_timeout": 5},
                )
    return _pool


def check_database() -> bool:
    pool = get_pool()
    if pool is None:
        return False
    with pool.connection() as connection:
        connection.execute("SELECT 1")
    return True
