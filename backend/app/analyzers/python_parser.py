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
        "symbol_info": python_symbols(tree),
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


DEFINITIONS = (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)


def python_symbols(tree):
    declarations = []
    references = []
    imports = {}

    def visit(node, scope="", owner="", receiver=""):
        if isinstance(node, DEFINITIONS):
            name = f"{scope}.{node.name}" if scope else node.name
            is_class = isinstance(node, ast.ClassDef)
            kind = "class" if is_class else "method" if scope and scope == owner else "function"
            declarations.append((name, kind, node.lineno))
            if scope:
                references.append((scope, "contains", name, True))
            if is_class:
                for base in node.bases:
                    references.append((name, "extends", ast.unparse(base), False))
            args = [] if is_class else node.args.posonlyargs + node.args.args
            receiver = args[0].arg if kind == "method" and args and not any(
                isinstance(d, ast.Name) and d.id == "staticmethod" for d in node.decorator_list
            ) else ""
            for child in node.body:
                visit(child, name, name if is_class else owner, receiver)
            return
        if not scope and isinstance(node, ast.ImportFrom):
            for alias in node.names:
                imports[alias.asname or alias.name] = ("." * node.level + (node.module or ""), alias.name)
        elif not scope and isinstance(node, ast.Import):
            for alias in node.names:
                imports[alias.asname or alias.name] = (alias.name, "")
        elif scope and isinstance(node, ast.Call):
            target = node.func
            if isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name) and target.value.id == receiver:
                references.append((scope, "calls", f"{owner}.{target.attr}", True))
            elif isinstance(target, (ast.Name, ast.Attribute)):
                references.append((scope, "calls", ast.unparse(target), False))
        if not isinstance(node, ast.Lambda):
            for child in ast.iter_child_nodes(node):
                visit(child, scope, owner, receiver)

    visit(tree)
    return declarations, references, imports
