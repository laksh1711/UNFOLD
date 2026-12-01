from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path
from typing import Any

from app.analyzers.classifier import CATEGORY_COLORS, classify_file, detect_entry_points, detect_frameworks
from app.analyzers.js_parser import parse_javascript, resolve_js_import
from app.analyzers.parse_cache import parse_cached
from app.analyzers.python_parser import parse_python, resolve_python_import
from app.services.repository_files import read_repository_text
from app.utils.ids import file_id_for


STDLIB_HINTS = {
    "os",
    "sys",
    "re",
    "json",
    "pathlib",
    "typing",
    "asyncio",
    "datetime",
    "collections",
    "functools",
    "itertools",
    "math",
    "http",
    "unittest",
    "logging",
    "uuid",
    "hashlib",
    "tempfile",
    "shutil",
    "subprocess",
    "argparse",
    "copy",
    "enum",
    "abc",
    "dataclasses",
    "contextlib",
    "inspect",
    "ast",
    "zipfile",
    "io",
    "time",
    "random",
}


from .symbol_graph import build_symbol_graph


def build_analysis(
    files: list[dict[str, Any]],
    tree: dict[str, Any],
    repository_root: Path | None = None,
) -> dict[str, Any]:
    path_index = {file["path"]: file["id"] for file in files}
    by_id = {file["id"]: file for file in files}
    parsed: dict[str, dict[str, Any]] = {}

    for file in files:
        ext = file["extension"]
        source = file.get("content") or ""
        if not source and repository_root and file.get("analyzed"):
            try:
                source = read_repository_text(repository_root, file["path"])
            except OSError:
                source = ""
        if ext == ".py":
            parsed[file["id"]] = parse_cached(ext, file["path"], source, parse_python)
        elif ext in {".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"}:
            parsed[file["id"]] = parse_cached(ext, file["path"], source, parse_javascript)
        else:
            parsed[file["id"]] = {
                "imports": [],
                "exports": [],
                "classes": [],
                "functions": [],
                "inheritance": [],
                "has_main_guard": False,
                "parse_error": None,
            }
        file["has_main_guard"] = parsed[file["id"]].get("has_main_guard", False)
        file["exports"] = parsed[file["id"]].get("exports", [])
        file["symbols"] = {
            "classes": parsed[file["id"]].get("classes", []),
            "functions": parsed[file["id"]].get("functions", []),
        }
        file["parse_error"] = parsed[file["id"]].get("parse_error")
        file["category"] = classify_file(file["path"], file["name"], file["extension"], file["exports"])

    package_scripts = _package_scripts(files, repository_root)
    entry_points = detect_entry_points(files, package_scripts)
    entry_ids = {item["file_id"] for item in entry_points}
    symbol_index: dict[str, str] = {}
    for file in files:
        info = parsed[file["id"]]
        names = set(info.get("exports") or [])
        names.update(item.get("name", "") for item in info.get("classes") or [])
        for name in names:
            if name:
                symbol_index.setdefault(name, file["id"])

    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []
    inbound: dict[str, list[str]] = defaultdict(list)
    outbound: dict[str, list[str]] = defaultdict(list)
    external_counts: dict[str, int] = defaultdict(int)
    edge_ids: set[str] = set()

    for file in files:
        info = parsed[file["id"]]
        internal: list[str] = []
        external: list[str] = []
        unresolved: list[str] = []
        for item in info.get("imports", []):
            spec = item.get("module") or ""
            resolved = None
            if file["extension"] == ".py":
                import_root = spec.split(".")[0].lstrip(".")
                resolved = resolve_python_import(spec, file["path"], path_index)
                if resolved:
                    pass
                elif not spec or import_root in STDLIB_HINTS:
                    external.append(spec or import_root)
                elif spec.startswith("."):
                    unresolved.append(spec)
                else:
                    external.append(spec)
            else:
                if spec.startswith("."):
                    resolved = resolve_js_import(spec, file["path"], path_index)
                    if not resolved:
                        unresolved.append(spec)
                else:
                    external.append(spec)
            if resolved:
                target_id = path_index[resolved]
                if target_id == file["id"]:
                    continue
                internal.append(resolved)
                edge_id = f"{file['id']}__imports__{target_id}"
                if edge_id not in edge_ids:
                    edge_ids.add(edge_id)
                    edges.append(
                        {
                            "id": edge_id,
                            "source": file["id"],
                            "target": target_id,
                            "type": "smoothstep",
                            "label": "imports",
                            "data": {"relationship": "imports", "spec": spec},
                        }
                    )
                    outbound[file["id"]].append(target_id)
                    inbound[target_id].append(file["id"])

        for relation in info.get("inheritance", []):
            parent = relation.get("parent")
            if not parent:
                continue
            target = symbol_index.get(parent)
            if target and target != file["id"]:
                edge_id = f"{file['id']}__extends__{target}"
                if edge_id not in edge_ids:
                    edge_ids.add(edge_id)
                    edges.append(
                        {
                            "id": edge_id,
                            "source": file["id"],
                            "target": target,
                            "type": "smoothstep",
                            "label": "extends",
                            "data": {"relationship": "extends", "spec": parent},
                        }
                    )

        file["internal_dependencies"] = sorted(set(internal))
        file["external_dependencies"] = sorted(set(external))
        file["unresolved_dependencies"] = sorted(set(unresolved))
        file["import_count"] = len(info.get("imports", []))
        file["export_count"] = len(file.get("exports") or [])
        external_counts[file["id"]] = len(set(external))

    n = len(files)
    e = len(edges)
    density = (e / (n * (n - 1))) if n > 1 else 0.0

    for file in files:
        in_deg = len(set(inbound[file["id"]]))
        out_deg = len(set(outbound[file["id"]]))
        rank = in_deg + out_deg
        centrality = rank / (n - 1) if n > 1 else 0.0
        file["in_degree"] = in_deg
        file["out_degree"] = out_deg
        file["rank"] = rank
        file["centrality"] = round(centrality, 4)
        file["is_entry"] = file["id"] in entry_ids
        nodes.append(
            {
                "id": file["id"],
                "type": "fileNode",
                "position": {"x": 0, "y": 0},
                "data": {
                    "name": file["name"],
                    "path": file["path"],
                    "category": file["category"],
                    "color": CATEGORY_COLORS.get(file["category"], "#C4B5FD"),
                    "linesOfCode": file["lines_of_code"],
                    "dependencyCount": out_deg,
                    "dependents": in_deg,
                    "rank": rank,
                    "status": "entry" if file["is_entry"] else "active",
                    "extension": file["extension"],
                    "externalCount": external_counts[file["id"]],
                },
            }
        )

    overview = _build_overview(files, edges)
    tech = detect_frameworks(files, repository_root)
    categories = defaultdict(int)
    for file in files:
        categories[file["category"]] += 1

    public_files = [_public_file(file, inbound, outbound, by_id) for file in files]

    return {
        "files": public_files,
        "file_index": {file["id"]: file for file in public_files},
        "raw_files": files,
        "tree": tree,
        "graph": {
            "nodes": nodes,
            "edges": edges,
            "stats": {
                "nodeCount": n,
                "edgeCount": e,
                "density": round(density, 4),
                "internalDependencies": e,
                "externalDependencies": sum(external_counts.values()),
                "visibleEdges": e,
            },
        },
        "overview": overview,
        "symbol_graph": build_symbol_graph(files, parsed, path_index),
        "entry_points": entry_points,
        "categories": dict(categories),
        "languages": tech["languages"],
        "frameworks": tech["frameworks"],
        "libraries": tech["libraries"],
        "inbound": {key: sorted(set(val)) for key, val in inbound.items()},
        "outbound": {key: sorted(set(val)) for key, val in outbound.items()},
    }


def _public_file(file: dict[str, Any], inbound: dict, outbound: dict, by_id: dict) -> dict[str, Any]:
    dependents = [by_id[fid]["path"] for fid in sorted(set(inbound.get(file["id"], []))) if fid in by_id]
    return {
        "id": file["id"],
        "name": file["name"],
        "path": file["path"],
        "extension": file["extension"],
        "category": file["category"],
        "lines_of_code": file["lines_of_code"],
        "size_bytes": file["size_bytes"],
        "import_count": file.get("import_count", 0),
        "export_count": file.get("export_count", 0),
        "exports": file.get("exports", []),
        "symbols": file.get("symbols", {}),
        "internal_dependencies": file.get("internal_dependencies", []),
        "external_dependencies": file.get("external_dependencies", []),
        "unresolved_dependencies": file.get("unresolved_dependencies", []),
        "dependents": dependents,
        "in_degree": file.get("in_degree", 0),
        "out_degree": file.get("out_degree", 0),
        "rank": file.get("rank", 0),
        "centrality": file.get("centrality", 0),
        "is_entry": file.get("is_entry", False),
        "parse_error": file.get("parse_error"),
        "analyzed": file.get("analyzed", False),
    }


def _package_scripts(files: list[dict[str, Any]], root: Path | None = None) -> dict[str, str]:
    for file in files:
        if file["name"] == "package.json":
            try:
                content = file.get("content") or ""
                if not content and root:
                    content = read_repository_text(root, file["path"])
                data = json.loads(content or "{}")
                scripts = data.get("scripts") or {}
                return {str(k): str(v) for k, v in scripts.items()}
            except (OSError, json.JSONDecodeError):
                return {}
    return {}


def _build_overview(files: list[dict[str, Any]], edges: list[dict[str, Any]]) -> dict[str, Any]:
    groups: dict[str, dict[str, Any]] = {}
    file_group: dict[str, str] = {}
    group_outbound: dict[str, int] = defaultdict(int)
    group_inbound: dict[str, int] = defaultdict(int)
    for file in files:
        parts = file["path"].split("/")
        if len(parts) == 1:
            key = "root"
            label = "Root"
        else:
            key = parts[0]
            label = parts[0]
        file_group[file["id"]] = key
        group = groups.setdefault(
            key,
            {
                "id": f"module-{file_id_for(key)}",
                "name": label,
                "path": key if key != "root" else "",
                "fileIds": [],
                "categories": defaultdict(int),
                "loc": 0,
            },
        )
        group["fileIds"].append(file["id"])
        group["categories"][file["category"]] += 1
        group["loc"] += file["lines_of_code"]

    module_edges = []
    seen = set()
    for edge in edges:
        src = file_group.get(edge["source"])
        tgt = file_group.get(edge["target"])
        if not src or not tgt or src == tgt:
            continue
        key = (src, tgt, edge["data"]["relationship"])
        if key in seen:
            continue
        seen.add(key)
        group_outbound[src] += 1
        group_inbound[tgt] += 1
        module_edges.append(
            {
                "id": f"mod-{groups[src]['id']}-{groups[tgt]['id']}",
                "source": groups[src]["id"],
                "target": groups[tgt]["id"],
                "type": "smoothstep",
                "label": edge["data"]["relationship"],
                "data": {"relationship": edge["data"]["relationship"]},
            }
        )

    nodes = []
    for key, group in groups.items():
        top_cat = max(group["categories"], key=group["categories"].get) if group["categories"] else "File"
        nodes.append(
            {
                "id": group["id"],
                "type": "fileNode",
                "position": {"x": 0, "y": 0},
                "data": {
                    "name": group["name"],
                    "path": group["path"] or "/",
                    "category": top_cat,
                    "color": CATEGORY_COLORS.get(top_cat, "#C4B5FD"),
                    "linesOfCode": group["loc"],
                    "dependencyCount": group_outbound[key],
                    "dependents": group_inbound[key],
                    "rank": len(group["fileIds"]),
                    "status": "module",
                    "fileIds": group["fileIds"],
                    "isModule": True,
                },
            }
        )

    n = len(nodes)
    e = len(module_edges)
    density = (e / (n * (n - 1))) if n > 1 else 0.0
    return {
        "nodes": nodes,
        "edges": module_edges,
        "groups": {
            key: {
                "id": group["id"],
                "name": group["name"],
                "fileIds": group["fileIds"],
                "categories": dict(group["categories"]),
            }
            for key, group in groups.items()
        },
        "stats": {
            "nodeCount": n,
            "edgeCount": e,
            "density": round(density, 4),
            "internalDependencies": e,
            "externalDependencies": 0,
            "visibleEdges": e,
        },
    }
