from __future__ import annotations

from pathlib import Path

from app.services.repository_files import read_repository_text

from pathlib import Path


CATEGORY_COLORS = {
    "Component": "#A78BFA",
    "Page": "#60A5FA",
    "Store": "#FBBF24",
    "API": "#FB7185",
    "Utility": "#67E8F9",
    "Schema": "#2DD4BF",
    "Config": "#9294A3",
    "File": "#C4B5FD",
}

ENTRY_NAMES = {
    "main.py",
    "app.py",
    "server.py",
    "wsgi.py",
    "asgi.py",
    "manage.py",
    "index.js",
    "index.ts",
    "index.jsx",
    "index.tsx",
    "main.js",
    "main.ts",
    "main.jsx",
    "main.tsx",
    "server.js",
    "server.ts",
    "app.js",
    "app.ts",
}


def classify_file(path: str, name: str, extension: str, exports: list[str] | None = None) -> str:
    posix = path.replace("\\", "/").lower()
    stem = Path(name).stem.lower()
    parts = posix.split("/")

    if extension in {".json", ".yml", ".yaml", ".toml", ".ini", ".env"} or "config" in stem or stem.endswith(".config"):
        if name.lower() in {"package.json", "tsconfig.json", "pyproject.toml", "components.json"} or "config" in posix:
            return "Config"
    if name.lower() in {"vite.config.ts", "vite.config.js", "tailwind.config.js", "tailwind.config.ts"}:
        return "Config"
    if any(part in {"pages", "views", "screens", "routes"} for part in parts) and extension in {".tsx", ".jsx", ".ts", ".js"}:
        return "Page"
    if any(part in {"components", "ui"} for part in parts) or "component" in stem:
        return "Component"
    if any(part in {"store", "stores", "redux", "state"} for part in parts) or stem.endswith("store"):
        return "Store"
    if any(part in {"api", "routes", "routers", "controllers", "endpoints"} for part in parts):
        return "API"
    if any(part in {"models", "schema", "schemas", "types"} for part in parts) or "schema" in stem:
        return "Schema"
    if any(part in {"utils", "util", "helpers", "lib", "services"} for part in parts) or stem.endswith(("util", "utils", "helper", "service")):
        return "Utility"
    if extension in {".css", ".scss", ".md", ".html"}:
        return "File"
    if exports and any(item[0].isupper() for item in exports if item):
        if extension in {".tsx", ".jsx"}:
            return "Component"
    return "File"


def detect_entry_points(files: list[dict], package_scripts: dict[str, str] | None = None) -> list[dict]:
    entries: list[dict] = []
    script_targets = set()
    for value in (package_scripts or {}).values():
        for token in value.replace("&&", " ").split():
            if "/" in token or token.endswith((".js", ".ts", ".py")):
                script_targets.add(token.lstrip("./"))

    for file in files:
        path = file["path"]
        name = file["name"].lower()
        confidence = None
        reason = None
        if path in script_targets or path.endswith(tuple(script_targets)):
            confidence = "confirmed"
            reason = "Referenced by a package script"
        elif name in ENTRY_NAMES and any(
            segment in {"src", "backend", "frontend", "app", "server"} or path.count("/") <= 1
            for segment in Path(path).parts
        ):
            # index files in component folders are not treated as app entry points
            parent = Path(path).parent.name.lower()
            if name.startswith("index.") and parent in {"components", "ui", "hooks", "utils", "store", "stores"}:
                continue
            if name.startswith("index.") and parent not in {"src", "frontend", "backend", "app", "server", ""} and path.count("/") > 2:
                continue
            confidence = "likely"
            reason = f"Common entry-point filename ({name})"
        elif file.get("has_main_guard"):
            confidence = "likely"
            reason = "Contains a Python __main__ guard"
        if confidence:
            entries.append(
                {
                    "file_id": file["id"],
                    "path": path,
                    "confidence": confidence,
                    "reason": reason,
                }
            )
    return entries


def detect_frameworks(files: list[dict], root: Path | None = None) -> dict[str, list[str]]:
    languages: dict[str, int] = {}
    frameworks: set[str] = set()
    libraries: set[str] = set()

    package_json = next((f for f in files if f["name"] == "package.json"), None)
    requirements = next((f for f in files if f["name"] in {"requirements.txt", "pyproject.toml"}), None)

    for file in files:
        ext = file.get("extension")
        mapping = {
            ".py": "Python",
            ".ts": "TypeScript",
            ".tsx": "TypeScript",
            ".js": "JavaScript",
            ".jsx": "JavaScript",
            ".css": "CSS",
            ".scss": "SCSS",
            ".html": "HTML",
            ".md": "Markdown",
            ".json": "JSON",
        }
        lang = mapping.get(ext)
        if lang:
            languages[lang] = languages.get(lang, 0) + 1

    blob = ""
    if package_json:
        content = package_json.get("content", "")
        if not content and root:
            try:
                content = read_repository_text(root, package_json["path"])
            except OSError:
                content = ""
        blob += content
    if requirements:
        content = requirements.get("content", "")
        if not content and root:
            try:
                content = read_repository_text(root, requirements["path"])
            except OSError:
                content = ""
        blob += "\n" + content

    checks = {
        "React": ["react"],
        "Vite": ["vite"],
        "FastAPI": ["fastapi"],
        "Flask": ["flask"],
        "Django": ["django"],
        "Express": ["express"],
        "Next.js": ["next"],
        "Zustand": ["zustand"],
        "React Router": ["react-router"],
        "Tailwind CSS": ["tailwindcss"],
        "Pydantic": ["pydantic"],
        "Uvicorn": ["uvicorn"],
        "SQLAlchemy": ["sqlalchemy"],
        "Prisma": ["prisma"],
        "Supabase": ["supabase"],
    }
    lower = blob.lower()
    for label, needles in checks.items():
        if any(needle in lower for needle in needles):
            if label in {"React", "Vite", "FastAPI", "Flask", "Django", "Express", "Next.js"}:
                frameworks.add(label)
            else:
                libraries.add(label)

    return {
        "languages": languages,
        "frameworks": sorted(frameworks),
        "libraries": sorted(libraries),
    }
