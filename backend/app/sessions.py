import hashlib
import secrets
import time
from threading import Lock

from fastapi import HTTPException, Request

from app.config import settings
from app.database import get_pool

COOKIE = "unfold_session"
LIFETIME = 8 * 60 * 60
_local = {}
_lock = Lock()


def _key(value):
    return hashlib.sha256(value.encode()).hexdigest()


def issue(account, name, token):
    value = secrets.token_urlsafe(32)
    key = _key(value)
    expires = int(time.time()) + LIFETIME
    pool = get_pool()
    if pool is None:
        with _lock:
            for expired in [k for k, row in _local.items() if row[3] <= time.time()]:
                del _local[expired]
            _local[key] = (account, name, token, expires)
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
        with _lock:
            _local.pop(key, None)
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
        with _lock:
            row = _local.get(key)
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
