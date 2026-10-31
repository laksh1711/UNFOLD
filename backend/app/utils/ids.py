import hashlib
import re
import uuid


def new_id() -> str:
    return uuid.uuid4().hex[:12]


def file_id_for(path: str) -> str:
    digest = hashlib.sha1(path.encode("utf-8")).hexdigest()[:16]
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", path).strip("-").lower()[:48]
    return f"{slug}-{digest}" if slug else digest
