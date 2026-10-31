from __future__ import annotations

import hashlib
from collections import OrderedDict
from threading import Lock
from typing import Any, Callable


_MAX_CACHE_ENTRIES = 64
_MAX_CACHEABLE_SOURCE_CHARS = 16 * 1024
_cache: OrderedDict[tuple[str, str], dict[str, Any]] = OrderedDict()
_lock = Lock()


def parse_cached(
    extension: str,
    path: str,
    source: str,
    parser: Callable[[str, str], dict[str, Any]],
) -> dict[str, Any]:
    if len(source) > _MAX_CACHEABLE_SOURCE_CHARS:
        return parser(path, source)

    key = (extension, hashlib.sha256(source.encode("utf-8")).hexdigest())
    with _lock:
        result = _cache.get(key)
        if result is not None:
            _cache.move_to_end(key)
            return {**result, "source_path": path}

    result = parser(path, source)
    cached = {name: value for name, value in result.items() if name != "source_path"}
    with _lock:
        _cache[key] = cached
        _cache.move_to_end(key)
        while len(_cache) > _MAX_CACHE_ENTRIES:
            _cache.popitem(last=False)
    return result
