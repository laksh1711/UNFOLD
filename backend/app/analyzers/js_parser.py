from __future__ import annotations

import re
from pathlib import Path
from typing import Any


IMPORT_FROM_RE = re.compile(
    r"""(?:import|export)\s+(?:type\s+)?(?:[\w*\s{},$]+from\s+)?['"]([^'"]+)['"]""",
    re.MULTILINE,
)
EXPORT_NAMES_RE = re.compile(
    r"""export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|enum|type|interface)\s+([A-Za-z_$][\w$]*)"""
)
REQUIRE_RE = re.compile(r"""require\(\s*['"]([^'"]+)['"]\s*\)""")
DYNAMIC_IMPORT_RE = re.compile(r"""import\(\s*['"]([^'"]+)['"]\s*\)""")
EXTENDS_RE = re.compile(r"""class\s+([A-Za-z_$][\w$]*)\s+extends\s+([A-Za-z_$][\w$]*)""")

RESOLVE_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ""]


def parse_javascript(path: str, source: str) -> dict[str, Any]:
    specs: list[str] = []
    for regex in (IMPORT_FROM_RE, REQUIRE_RE, DYNAMIC_IMPORT_RE):
        specs.extend(regex.findall(source))

    imports = [{"module": spec, "kind": _kind_for(spec, source)} for spec in _unique(specs)]
    exports = EXPORT_NAMES_RE.findall(source)
    inheritance = [{"child": child, "parent": parent} for child, parent in EXTENDS_RE.findall(source)]
    return {
        "imports": imports,
        "exports": exports,
        "classes": [{"name": item["child"], "bases": [item["parent"]]} for item in inheritance],
        "functions": [],
        "inheritance": inheritance,
        "has_main_guard": False,
        "parse_error": None,
        "source_path": path,
    }


def resolve_js_import(spec: str, current_path: str, path_index: dict[str, str]) -> str | None:
    if not spec.startswith("."):
        return None
    current_dir = Path(current_path).parent
    raw = (current_dir / spec).as_posix()
    candidates = []
    for ext in RESOLVE_EXTS:
        candidates.append(raw + ext)
        candidates.append(raw + "/index" + (ext or ".ts"))
        candidates.append(raw + "/index" + (ext or ".js"))
    normalized = []
    for candidate in candidates:
        cleaned = _normalize(candidate)
        if cleaned:
            normalized.append(cleaned)
    for option in normalized:
        if option in path_index:
            return option
    return None


def _kind_for(spec: str, source: str) -> str:
    if f"export" in source and spec in source:
        if re.search(rf"export\s+.*from\s+['\"]{re.escape(spec)}['\"]", source):
            return "reexport"
    if spec.startswith("."):
        return "relative"
    return "package"


def _unique(values: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        if value not in seen:
            seen.add(value)
            result.append(value)
    return result


def _normalize(path: str) -> str:
    parts: list[str] = []
    for part in path.replace("\\", "/").split("/"):
        if part in ("", "."):
            continue
        if part == "..":
            if parts:
                parts.pop()
            continue
        parts.append(part)
    return "/".join(parts)
