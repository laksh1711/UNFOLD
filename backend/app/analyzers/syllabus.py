from __future__ import annotations

from typing import Any


def build_syllabus(analysis: dict[str, Any]) -> list[dict[str, Any]]:
    files = analysis["files"]
    by_path = {file["path"].lower(): file for file in files}
    sections: list[dict[str, Any]] = []

    def pick(predicate) -> list[dict[str, Any]]:
        return [file for file in files if predicate(file)]

    readme = pick(lambda f: f["name"].lower().startswith("readme"))
    configs = pick(lambda f: f["category"] == "Config")
    entries = [file for file in files if file.get("is_entry")]
    pages = pick(lambda f: f["category"] == "Page")
    components = pick(lambda f: f["category"] == "Component")
    apis = pick(lambda f: f["category"] == "API")
    stores = pick(lambda f: f["category"] == "Store")
    schemas = pick(lambda f: f["category"] == "Schema")
    utils = pick(lambda f: f["category"] == "Utility")
    auth = [
        file
        for file in files
        if any(token in file["path"].lower() for token in ("auth", "login", "session", "jwt", "password"))
    ]
    db = [
        file
        for file in files
        if any(token in file["path"].lower() for token in ("db", "database", "schema", "sql", "prisma", "model"))
        or file["category"] == "Schema"
    ]

    def section(sid: str, title: str, explanation: str, items: list[dict[str, Any]]) -> None:
        if not items:
            return
        ordered = sorted(items, key=lambda f: (-f.get("rank", 0), f["path"]))[:12]
        sections.append(
            {
                "id": sid,
                "title": title,
                "explanation": explanation,
                "files": [
                    {"id": file["id"], "name": file["name"], "path": file["path"], "category": file["category"]}
                    for file in ordered
                ],
            }
        )

    section("fundamentals", "Project fundamentals", "Start with documentation and top-level files that describe the project.", readme or files[:8])
    section("entry", "Application entry points", "These files are likely where the application starts. Labels come from filenames, package scripts, or a Python __main__ guard — they are not proof of runtime execution order.", entries)
    section("config", "Core configuration", "Configuration and manifests that define how the project is built and run.", configs)
    section("modules", "Main modules", "Highest-connectivity files and shared utilities that other modules depend on.", sorted(files, key=lambda f: -f.get("rank", 0))[:10])
    if stores or apis or pages:
        section(
            "data-flow",
            "Data flow",
            "Follow pages, stores, and API modules to see how UI state reaches backend routes. This is inferred from imports, not observed runtime traces.",
            pages + stores + apis,
        )
    section("auth", "Authentication", "Files whose paths or names suggest authentication, sessions, or identity.", auth)
    section("database", "Database interactions", "Schema, models, and data-access modules identified from paths and categories.", db)
    section("components", "Important components", "UI components and pages worth inspecting after the core architecture.", components + pages)
    section("utilities", "Shared utilities", "Helper and service modules used across the codebase.", utils)

    # Keep unique sections that actually had files
    seen = set()
    unique = []
    for item in sections:
        if item["id"] in seen:
            continue
        seen.add(item["id"])
        unique.append(item)
    _ = by_path
    return unique
