from __future__ import annotations

import ast
from pathlib import Path
from typing import Any


def parse_python(path: str, source: str) -> dict[str, Any]:
    imports: list[dict[str, str]] = []
    exports: list[str] = []
    classes: list[dict[str, Any]] = []
    functions: list[str] = []
    inheritance: list[dict[str, str]] = []
    parse_error: str | None = None

    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        return {
            "imports": [],
            "exports": [],
            "classes": [],
            "functions": [],
            "inheritance": [],
            "has_main_guard": "if __name__" in source,
            "parse_error": f"SyntaxError: {exc.msg} (line {exc.lineno})",
        }

    for node in tree.body:
        if isinstance(node, ast.Import):
            for alias in node.names:
                imports.append({"module": alias.name, "name": alias.asname or alias.name, "kind": "import"})
        elif isinstance(node, ast.ImportFrom):
            module = node.module or ""
            prefix = "." * node.level
            for alias in node.names:
                imports.append(
                    {
                        "module": f"{prefix}{module}",
                        "name": alias.name,
                        "kind": "from",
                    }
                )
        elif isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef):
            functions.append(node.name)
            exports.append(node.name)
        elif isinstance(node, ast.ClassDef):
            bases = [ast.unparse(base) if hasattr(ast, "unparse") else getattr(base, "id", "") for base in node.bases]
            classes.append({"name": node.name, "bases": bases})
            exports.append(node.name)
            for base in bases:
                if base:
                    inheritance.append({"child": node.name, "parent": base})
        elif isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id.isupper():
                    exports.append(target.id)

    has_main_guard = False
    for node in tree.body:
        if isinstance(node, ast.If):
            test = ast.dump(node.test)
            if "__name__" in test and "__main__" in test:
                has_main_guard = True

    return {
        "imports": imports,
        "exports": exports,
        "classes": classes,
        "functions": functions,
        "inheritance": inheritance,
        "has_main_guard": has_main_guard,
        "parse_error": parse_error,
        "source_path": path,
    }


def resolve_python_import(module: str, current_path: str, path_index: dict[str, str]) -> str | None:
    if not module or module.startswith("."):
        current = Path(current_path).parent
        rel = module.lstrip(".")
        dots = len(module) - len(module.lstrip("."))
        parent = current
        for _ in range(max(dots - 1, 0)):
            parent = parent.parent
        candidate = parent / rel.replace(".", "/") if rel else parent
        return _existing_python(candidate, path_index)

    candidate = Path(module.replace(".", "/"))
    resolved = _existing_python(candidate, path_index)
    if resolved:
        return resolved

    current = Path(current_path).parent
    module_path = Path(module.replace(".", "/"))
    while True:
        resolved = _existing_python(current / module_path, path_index)
        if resolved:
            return resolved
        if current.parent == current or str(current) in {".", ""}:
            break
        current = current.parent
    return None


def _existing_python(candidate: Path, path_index: dict[str, str]) -> str | None:
    posix = str(candidate).replace("\\", "/")
    options = [
        posix + ".py",
        posix + "/__init__.py",
        posix,
    ]
    for option in options:
        option = option.lstrip("./")
        if option in path_index:
            return option
    return None
