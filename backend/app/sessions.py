import hashlib
import os
import secrets
import sqlite3
import time
from contextlib import closing

from fastapi import HTTPException, Request

from app.config import settings
from app.database import get_pool

COOKIE = "unfold_session"
LIFETIME = 8 * 60 * 60


def _key(value):
    return hashlib.sha256(value.encode()).hexdigest()


def _local_connection():
    path = settings.storage_dir / "sessions.sqlite3"
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor = os.open(path, os.O_CREAT | os.O_RDWR, 0o600)
    os.close(descriptor)
    os.chmod(path, 0o600)
    connection = sqlite3.connect(path, timeout=5)
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS login_sessions (
            id TEXT PRIMARY KEY,
            account TEXT NOT NULL,
            name TEXT NOT NULL,
            token TEXT NOT NULL,
            expires INTEGER NOT NULL
        )
        """
    )
    return connection


def issue(account, name, token):
    value = secrets.token_urlsafe(32)
    key = _key(value)
    expires = int(time.time()) + LIFETIME
    pool = get_pool()
    if pool is None:
        with closing(_local_connection()) as conn, conn:
            conn.execute("DELETE FROM login_sessions WHERE expires <= ?", (int(time.time()),))
            conn.execute(
                "INSERT INTO login_sessions (id, account, name, token, expires) VALUES (?, ?, ?, ?, ?)",
                (key, account, name, token, expires),
            )
    else:
        with pool.connection() as conn:
            conn.execute("DELETE FROM login_sessions WHERE expires <= %s", (int(time.time()),))
            conn.execute("INSERT INTO login_sessions (id, account, name, token, expires) VALUES (%s,%s,%s,%s,%s)",
                         (key, account, name, token, expires))
    return value


def revoke(value):
    if not value:
        return
    key = _key(value)
    pool = get_pool()
    if pool is None:
        with closing(_local_connection()) as conn, conn:
            conn.execute("DELETE FROM login_sessions WHERE id = ?", (key,))
    else:
        with pool.connection() as conn:
            conn.execute("DELETE FROM login_sessions WHERE id = %s", (key,))


def session(request: Request):
    value = request.cookies.get(COOKIE)
    if not value:
        return None
    key = _key(value)
    pool = get_pool()
    if pool is None:
        with closing(_local_connection()) as conn, conn:
            row = conn.execute(
                "SELECT account, name, token, expires FROM login_sessions WHERE id = ?",
                (key,),
            ).fetchone()
            if row and row[3] <= time.time():
                conn.execute("DELETE FROM login_sessions WHERE id = ?", (key,))
                row = None
    else:
        with pool.connection() as conn:
            row = conn.execute("SELECT account, name, token, expires FROM login_sessions WHERE id = %s", (key,)).fetchone()
    if row and row[3] > time.time():
        return {"account": row[0], "name": row[1], "token": row[2]}
    return None


def check_origin(request: Request):
    origin = request.headers.get("origin")
    if request.method not in {"GET", "HEAD", "OPTIONS"} and origin and origin != settings.app_origin.rstrip("/") and origin not in settings.cors_origin_list:
        raise HTTPException(403, "Unexpected request origin.")
