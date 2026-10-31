from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from app.services.repository_files import read_repository_text
from app.utils.secrets import contains_secret_pattern, redact


STOP = {
    "the",
    "and",
    "for",
    "with",
    "this",
    "that",
    "from",
    "what",
    "when",
    "where",
    "which",
    "does",
    "how",
    "are",
    "is",
    "in",
    "of",
    "to",
    "a",
    "an",
}


def retrieve_context(
    analysis: dict[str, Any],
    question: str,
    selected_file_id: str | None = None,
    limit: int = 8,
    repository_root: Path | None = None,
) -> list[dict[str, Any]]:
    tokens = [tok for tok in re.findall(r"[A-Za-z0-9_./-]+", question.lower()) if tok not in STOP and len(tok) > 2]
    files = analysis.get("raw_files") or []
    inbound = analysis.get("inbound") or {}
    outbound = analysis.get("outbound") or {}
    scored: list[tuple[float, dict[str, Any]]] = []

    for file in files:
        hay = " ".join(
            [
                file["path"].lower(),
                file["name"].lower(),
                file.get("category", "").lower(),
                " ".join(file.get("exports") or []),
                " ".join(file.get("internal_dependencies") or []),
            ]
        )
        score = 0.0
        for token in tokens:
            if token in hay:
                score += 3
            if token in file["path"].lower():
                score += 2
        if file.get("is_entry"):
            score += 0.5
        score += file.get("rank", 0) * 0.05
        if selected_file_id and file["id"] == selected_file_id:
            score += 8
        if score > 0:
            scored.append((score, file))

    scored.sort(key=lambda item: item[0], reverse=True)
    chosen = [item[1] for item in scored[:limit]]

    if selected_file_id:
        neighbor_ids = set(inbound.get(selected_file_id, []) + outbound.get(selected_file_id, []))
        by_id = {file["id"]: file for file in files}
        for nid in neighbor_ids:
            neighbor = by_id.get(nid)
            if neighbor and neighbor not in chosen:
                chosen.append(neighbor)
            if len(chosen) >= limit + 4:
                break

    if not chosen:
        chosen = sorted(files, key=lambda f: -f.get("rank", 0))[: min(6, len(files))]

    snippets = []
    for file in chosen[: limit + 2]:
        content = file.get("content") or ""
        if not content and repository_root:
            try:
                content = read_repository_text(repository_root, file["path"], max_bytes=16_000)
            except OSError:
                content = ""
        if contains_secret_pattern(content):
            content = redact(content)
        snippets.append(
            {
                "id": file["id"],
                "path": file["path"],
                "category": file.get("category"),
                "exports": file.get("exports", [])[:12],
                "internal_dependencies": file.get("internal_dependencies", [])[:12],
                "snippet": content[:3500],
            }
        )
    return snippets


def architecture_brief(analysis: dict[str, Any]) -> str:
    files = analysis.get("files") or []
    entries = analysis.get("entry_points") or []
    languages = analysis.get("languages") or {}
    frameworks = analysis.get("frameworks") or []
    top = sorted(files, key=lambda f: -f.get("rank", 0))[:12]
    lines = [
        f"Files analyzed: {len(files)}",
        f"Entry points found: {len(entries)}",
        f"Languages: {languages}",
        f"Frameworks: {frameworks}",
        f"Libraries: {analysis.get('libraries')}",
        "Representative entry points:",
    ]
    for item in entries[:20]:
        lines.append(f"- {item['path']} ({item['confidence']}: {item['reason']})")
    lines.append("Most connected files:")
    for file in top:
        lines.append(
            f"- {file['path']} [{file['category']}] rank={file['rank']} loc={file['lines_of_code']} imports={file['internal_dependencies'][:12]}"
        )
    return "\n".join(lines)


SYSTEM_RULES = """You are Unfold AI, a repository-aware architecture assistant.
You only answer from the supplied repository context.
Rules:
- Cite file paths when describing implementation details.
- Do not invent files, functions, classes, or dependencies.
- If the context is insufficient, say so explicitly.
- Distinguish observed import relationships from inferred runtime behavior.
- Do not claim you executed the code.
- Prefer concise, technical explanations.
- When listing files, use their exact repository-relative paths.
"""
