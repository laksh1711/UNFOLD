"""Build a static graph from Python declarations and explicit call targets."""
from .python_parser import resolve_python_import


def build_symbol_graph(files, parsed, path_index):
    nodes = {}
    edges = {}
    for file in files:
        for name, kind, line in parsed[file["id"]].get("symbol_info", ([], [], {}))[0]:
            key = (file["path"], name)
            nodes[key] = {
                "id": f'{file["id"]}:{name}', "position": {"x": 0, "y": 0},
                "data": {"name": name, "category": kind, "fileId": file["id"],
                         "path": f'{file["path"]}:{line}', "line": line},
            }
    for file in files:
        path = file["path"]
        _, refs, imports = parsed[file["id"]].get("symbol_info", ([], [], {}))
        aliases = sorted(imports, key=len, reverse=True)
        for caller, relation, name, exact in refs:
            target = (path, name)
            if not exact:
                parts = caller.split(".")[:-1]
                while parts:
                    enclosing = ".".join(parts)
                    candidate = (path, f"{enclosing}.{name}")
                    if nodes[(path, enclosing)]["data"]["category"] != "class" and candidate in nodes:
                        target = candidate
                        break
                    parts.pop()
                if target not in nodes:
                    for alias in aliases:
                        if name != alias and not name.startswith(alias + "."):
                            continue
                        module, member = imports[alias]
                        target = (resolve_python_import(module, path, path_index),
                                  (member + name[len(alias):]).strip("."))
                        break
            if target in nodes:
                source_id = nodes[(path, caller)]["id"]
                target_id = nodes[target]["id"]
                edge_id = f"{source_id}>{relation}>{target_id}"
                edges[edge_id] = {"id": edge_id, "source": source_id, "target": target_id,
                                  "label": relation, "data": {"relationship": relation}}
    count, links = len(nodes), len(edges)
    return {"nodes": list(nodes.values()), "edges": list(edges.values()),
            "stats": {"nodeCount": count, "edgeCount": links, "visibleEdges": links,
                      "internalDependencies": links, "externalDependencies": 0,
                      "density": links / (count * (count - 1)) if count > 1 else 0}}
