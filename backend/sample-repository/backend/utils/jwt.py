import json
import time

from config import settings


def encode_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": int(time.time()) + settings.token_ttl_minutes * 60,
    }
    return json.dumps(payload)


def decode_token(token: str) -> dict:
    data = json.loads(token)
    if data.get("exp", 0) < time.time():
        raise ValueError("Token expired")
    return data
