"""Deterministic static Python source-code parser built on Python's built-in ast module.

Analyzed Python files are read strictly as text data and are never executed or imported.
"""

from __future__ import annotations

import ast
import builtins
import json
import keyword
from pathlib import Path
from typing import Any

from .models import DiagnosticCategory, ParseDiagnostic, PythonParseResult
from .symbol_index import IndexedClass, IndexedModule, PythonSymbolIndex

SCHEMA_VERSION = "1.0.0"
IGNORED_DIRS = frozenset({
    ".git", ".venv", "venv", "__pycache__", "node_modules", "build", "dist", ".pytest_cache", ".mypy_cache"
})
BUILTIN_NAMES = frozenset(dir(builtins))


class PythonSourceParser:
    """Extracts packages, files, modules, classes, functions, methods, and typed relationships."""

    def parse_directory(
        self,
        project_root: Path | str,
        project_id: str,
        project_name: str,
        source_roots: list[Path | str] | None = None,
    ) -> PythonParseResult:
        """Discover and parse all .py files beneath project_root into a schema-compliant graph."""
        root = Path(project_root) if not isinstance(project_root, Path) else project_root
        if not root.exists() or not root.is_dir():
            raise ValueError(f"Project root directory does not exist: {root}")

        py_files = sorted(
            (
                p
                for p in root.rglob("*.py")
                if p.is_file() and not self._is_inside_ignored_dir(root, p)
            ),
            key=lambda p: self._to_posix_rel(root, p),
        )
        return self.parse_files(
            root,
            py_files,
            project_id,
            project_name,
            source_type="fixture",
            source_roots=source_roots,
        )

    def parse_files(
        self,
        project_root: Path | str,
        py_files: list[Path],
        project_id: str,
        project_name: str,
        source_type: str = "fixture",
        source_roots: list[Path | str] | None = None,
    ) -> PythonParseResult:
        """Parse an explicit list of Python file paths relative to project_root."""
        root = Path(project_root) if not isinstance(project_root, Path) else project_root
        if not root.exists() or not root.is_dir():
            raise ValueError(f"Project root directory does not exist: {root}")

        safe_project_id = project_id.strip() if project_id and project_id.strip() else "python-project"
        safe_name = project_name.strip() if project_name and project_name.strip() else safe_project_id

        diagnostics: list[ParseDiagnostic] = []
        if not py_files:
            diagnostics.append(
                ParseDiagnostic(
                    category=DiagnosticCategory.MISSING_INPUT,
                    file_path="",
                    line=None,
                    message="No Python source files found under project root.",
                )
            )

        existing_files: list[Path] = []
        for candidate in py_files:
            if candidate is None or not candidate.is_file():
                rel = "<null>" if candidate is None else self._to_posix_rel(root, candidate)
                diagnostics.append(
                    ParseDiagnostic(
                        category=DiagnosticCategory.MISSING_INPUT,
                        file_path=rel,
                        line=None,
                        message=f"Python source file does not exist: {rel}",
                    )
                )
            else:
                existing_files.append(candidate)

        resolved_source_roots = self._normalize_source_roots(root, source_roots)
        index = PythonSymbolIndex()
        node_map: dict[str, dict[str, Any]] = {}
        raw_edges: list[dict[str, Any]] = []

        project_node_id = f"project::{safe_project_id}"
        node_map[project_node_id] = {
            "id": project_node_id,
            "name": safe_project_id,
            "kind": "project",
            "language": "system",
            "file_path": None,
            "start_line": None,
            "end_line": None,
        }

        parsed_units: list[tuple[ast.Module, IndexedModule]] = []
        failed_files = 0

        # Pass 1: Parse ASTs and index packages, files, modules, classes, functions, and methods
        for py_file in existing_files:
            rel_path = self._to_posix_rel(root, py_file)
            try:
                source = py_file.read_text(encoding="utf-8")
                tree = ast.parse(source, filename=rel_path)
            except (SyntaxError, UnicodeDecodeError, ValueError) as exc:
                failed_files += 1
                line = getattr(exc, "lineno", None)
                diagnostics.append(
                    ParseDiagnostic(
                        category=DiagnosticCategory.MALFORMED_FILE,
                        file_path=rel_path,
                        line=line,
                        message=str(exc),
                    )
                )
                continue

            line_count = self._count_lines(source)
            pkg_parts, dotted_module, is_pkg_init = self._resolve_module_identity(
                root,
                py_file,
                rel_path,
                source_roots=resolved_source_roots,
            )

            parent_of_file_id = self._ensure_package_chain(
                root=root,
                py_file=py_file,
                pkg_parts=pkg_parts,
                project_node_id=project_node_id,
                index=index,
                node_map=node_map,
                raw_edges=raw_edges,
            )

            file_node_id = rel_path
            node_map.setdefault(
                file_node_id,
                {
                    "id": file_node_id,
                    "name": py_file.name,
                    "kind": "file",
                    "language": "python",
                    "file_path": rel_path,
                    "start_line": 1,
                    "end_line": line_count,
                },
            )
            raw_edges.append(
                {
                    "source": parent_of_file_id,
                    "target": file_node_id,
                    "kind": "contains",
                    "evidence_file": rel_path,
                    "evidence_line": 1,
                    "confidence": "static",
                }
            )

            module_node_id = f"python::mod::{dotted_module}"
            node_map.setdefault(
                module_node_id,
                {
                    "id": module_node_id,
                    "name": dotted_module,
                    "kind": "module",
                    "language": "python",
                    "file_path": rel_path,
                    "start_line": 1,
                    "end_line": line_count,
                },
            )
            raw_edges.append(
                {
                    "source": file_node_id,
                    "target": module_node_id,
                    "kind": "contains",
                    "evidence_file": rel_path,
                    "evidence_line": 1,
                    "confidence": "static",
                }
            )

            indexed_mod = IndexedModule(
                file_node_id=file_node_id,
                module_node_id=module_node_id,
                dotted_module=dotted_module,
                package_parts=pkg_parts,
                is_package_init=is_pkg_init,
                file_path=rel_path,
            )
            index.register_module(indexed_mod)
            self._index_module_body(
                body=tree.body,
                container_id=module_node_id,
                indexed_mod=indexed_mod,
                class_prefix="",
                func_prefix="",
                owner_class=None,
                index=index,
                node_map=node_map,
                raw_edges=raw_edges,
            )
            parsed_units.append((tree, indexed_mod))

        # Pass 2A: Resolve imports across all parsed modules before inheritance & calls
        module_import_bindings: dict[str, dict[str, str]] = {}
        external_bindings_by_file: dict[str, set[str]] = {}
        for tree, indexed_mod in parsed_units:
            bindings, external_names = self._extract_imports(
                tree=tree,
                indexed_mod=indexed_mod,
                index=index,
                raw_edges=raw_edges,
                diagnostics=diagnostics,
            )
            module_import_bindings[indexed_mod.file_path] = bindings
            external_bindings_by_file[indexed_mod.file_path] = external_names

        # Pass 2B: Inheritance & static call resolution
        resolved_calls = 0
        unresolved_calls = 0
        for tree, indexed_mod in parsed_units:
            r_count, u_count = self._extract_inheritance_and_calls(
                body=tree.body,
                indexed_mod=indexed_mod,
                owner_class=None,
                class_prefix="",
                func_prefix="",
                index=index,
                module_import_bindings=module_import_bindings,
                external_bindings=external_bindings_by_file.get(indexed_mod.file_path, set()),
                raw_edges=raw_edges,
                diagnostics=diagnostics,
            )
            resolved_calls += r_count
            unresolved_calls += u_count

        graph = {
            "schema_version": SCHEMA_VERSION,
            "project_id": safe_project_id,
            "project_metadata": {
                "name": safe_name,
                "languages": ["python"],
                "source_type": source_type,
                "file_count": len(existing_files),
                "notes": "Extracted by CodeAtlas PythonSourceParser (Python ast).",
            },
            "nodes": list(node_map.values()),
            "edges": self._deduplicate_edges(raw_edges),
        }

        return PythonParseResult(
            graph=graph,
            diagnostics=diagnostics,
            parsed_file_count=len(parsed_units),
            failed_file_count=failed_files,
            resolved_call_count=resolved_calls,
            unresolved_call_count=unresolved_calls,
        )

    def to_json(self, graph: dict[str, Any]) -> str:
        return json.dumps(graph, indent=2)

    def _ensure_package_chain(
        self,
        root: Path,
        py_file: Path,
        pkg_parts: list[str],
        project_node_id: str,
        index: PythonSymbolIndex,
        node_map: dict[str, dict[str, Any]],
        raw_edges: list[dict[str, Any]],
    ) -> str:
        if not pkg_parts:
            return project_node_id

        # Find directory corresponding to top-most package
        current_dir = py_file.parent
        for _ in range(len(pkg_parts) - 1):
            current_dir = current_dir.parent

        parent_id = project_node_id
        for idx in range(len(pkg_parts)):
            dotted_pkg = ".".join(pkg_parts[: idx + 1])
            init_file = current_dir / "__init__.py"
            pkg_node_id = f"python::pkg::{dotted_pkg}"

            if init_file.is_file():
                init_rel = self._to_posix_rel(root, init_file)
                init_lines = self._count_lines(init_file.read_text(encoding="utf-8"))
                pkg_file_path: str | None = init_rel
                pkg_start_line: int | None = 1
                pkg_end_line: int | None = init_lines
                edge_evidence_file: str | None = init_rel
                edge_evidence_line: int | None = 1
                pkg_extra: dict[str, Any] = {}
            else:
                # PEP 420 namespace package directory (no __init__.py file on disk)
                pkg_file_path = None
                pkg_start_line = None
                pkg_end_line = None
                edge_evidence_file = None
                edge_evidence_line = None
                pkg_extra = {"metadata": {"namespace_package": True}}

            index.register_package(dotted_pkg, pkg_node_id)
            node_map.setdefault(
                pkg_node_id,
                {
                    "id": pkg_node_id,
                    "name": dotted_pkg,
                    "kind": "package",
                    "language": "python",
                    "file_path": pkg_file_path,
                    "start_line": pkg_start_line,
                    "end_line": pkg_end_line,
                    **pkg_extra,
                },
            )
            raw_edges.append(
                {
                    "source": parent_id,
                    "target": pkg_node_id,
                    "kind": "contains",
                    "evidence_file": edge_evidence_file,
                    "evidence_line": edge_evidence_line,
                    "confidence": "static",
                }
            )
            parent_id = pkg_node_id
            if idx + 1 < len(pkg_parts):
                current_dir = current_dir / pkg_parts[idx + 1]

        return parent_id

    def _index_module_body(
        self,
        body: list[ast.stmt],
        container_id: str,
        indexed_mod: IndexedModule,
        class_prefix: str,
        func_prefix: str,
        owner_class: IndexedClass | None,
        index: PythonSymbolIndex,
        node_map: dict[str, dict[str, Any]],
        raw_edges: list[dict[str, Any]],
    ) -> None:
        rel_path = indexed_mod.file_path
        for stmt in body:
            if isinstance(stmt, ast.ClassDef):
                cls_path = f"{class_prefix}.{stmt.name}" if class_prefix else stmt.name
                cls_node_id = f"{rel_path}::{cls_path}"
                start_line = stmt.lineno
                end_line = stmt.end_lineno or start_line

                node_map.setdefault(
                    cls_node_id,
                    {
                        "id": cls_node_id,
                        "name": stmt.name,
                        "kind": "class",
                        "language": "python",
                        "file_path": rel_path,
                        "start_line": start_line,
                        "end_line": end_line,
                    },
                )
                raw_edges.append(
                    {
                        "source": container_id,
                        "target": cls_node_id,
                        "kind": "contains",
                        "evidence_file": rel_path,
                        "evidence_line": start_line,
                        "confidence": "static",
                    }
                )

                base_names = [self._expr_to_name(base) for base in stmt.bases]
                clean_bases = [b for b in base_names if b is not None]
                indexed_cls = IndexedClass(
                    node_id=cls_node_id,
                    name=stmt.name,
                    qualified_path=cls_path,
                    file_path=rel_path,
                    dotted_module=indexed_mod.dotted_module,
                    base_names=clean_bases,
                )
                if owner_class is None and not func_prefix:
                    index.register_class(indexed_mod, indexed_cls)
                else:
                    index.classes_by_node_id[cls_node_id] = indexed_cls

                self._index_module_body(
                    body=stmt.body,
                    container_id=cls_node_id,
                    indexed_mod=indexed_mod,
                    class_prefix=cls_path,
                    func_prefix="",
                    owner_class=indexed_cls,
                    index=index,
                    node_map=node_map,
                    raw_edges=raw_edges,
                )

            elif isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
                start_line = stmt.lineno
                end_line = stmt.end_lineno or start_line

                if owner_class is not None and not func_prefix:
                    fn_kind = "method"
                    fn_node_id = f"{rel_path}::{owner_class.qualified_path}.{stmt.name}"
                    owner_class.methods[stmt.name] = fn_node_id
                    next_func_prefix = f"{owner_class.qualified_path}.{stmt.name}"
                else:
                    fn_kind = "function"
                    fn_path = f"{func_prefix}.{stmt.name}" if func_prefix else stmt.name
                    fn_node_id = f"{rel_path}::{fn_path}"
                    if not func_prefix and owner_class is None:
                        indexed_mod.top_level_symbols.setdefault(stmt.name, fn_node_id)
                    next_func_prefix = fn_path

                node_map.setdefault(
                    fn_node_id,
                    {
                        "id": fn_node_id,
                        "name": stmt.name,
                        "kind": fn_kind,
                        "language": "python",
                        "file_path": rel_path,
                        "start_line": start_line,
                        "end_line": end_line,
                    },
                )
                raw_edges.append(
                    {
                        "source": container_id,
                        "target": fn_node_id,
                        "kind": "contains",
                        "evidence_file": rel_path,
                        "evidence_line": start_line,
                        "confidence": "static",
                    }
                )

                self._index_module_body(
                    body=stmt.body,
                    container_id=fn_node_id,
                    indexed_mod=indexed_mod,
                    class_prefix=class_prefix,
                    func_prefix=next_func_prefix,
                    owner_class=None,
                    index=index,
                    node_map=node_map,
                    raw_edges=raw_edges,
                )

    def _extract_imports(
        self,
        tree: ast.Module,
        indexed_mod: IndexedModule,
        index: PythonSymbolIndex,
        raw_edges: list[dict[str, Any]],
        diagnostics: list[ParseDiagnostic],
    ) -> tuple[dict[str, str], set[str]]:
        bindings: dict[str, str] = {}
        external_names: set[str] = set()
        rel_path = indexed_mod.file_path

        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    imported_name = alias.name
                    bound_name = alias.asname or imported_name.split(".")[0]
                    if self._record_ambiguous_import_if_needed(
                        imported_name, rel_path, node.lineno, index, diagnostics
                    ):
                        continue
                    target_mod = index.modules_by_dotted.get(imported_name)
                    if target_mod is not None:
                        raw_edges.append(
                            {
                                "source": indexed_mod.file_node_id,
                                "target": target_mod.file_node_id,
                                "kind": "imports",
                                "evidence_file": rel_path,
                                "evidence_line": node.lineno,
                                "confidence": "static",
                            }
                        )
                        if alias.asname:
                            bindings[alias.asname] = target_mod.file_node_id
                        else:
                            bindings[imported_name] = target_mod.file_node_id
                    elif imported_name in index.packages_by_dotted:
                        raw_edges.append(
                            {
                                "source": indexed_mod.file_node_id,
                                "target": index.packages_by_dotted[imported_name],
                                "kind": "imports",
                                "evidence_file": rel_path,
                                "evidence_line": node.lineno,
                                "confidence": "static",
                            }
                        )
                    else:
                        external_names.add(bound_name)
                        diagnostics.append(
                            ParseDiagnostic(
                                category=DiagnosticCategory.EXTERNAL_IMPORT,
                                file_path=rel_path,
                                line=node.lineno,
                                message=f"External import skipped: {imported_name}",
                            )
                        )

            elif isinstance(node, ast.ImportFrom):
                if node.level > 0:
                    target_dotted = index.resolve_relative_module(indexed_mod, node.level, node.module)
                    if target_dotted is None:
                        diagnostics.append(
                            ParseDiagnostic(
                                category=DiagnosticCategory.UNRESOLVED_IMPORT,
                                file_path=rel_path,
                                line=node.lineno,
                                message="Relative import escapes package root.",
                            )
                        )
                        continue
                else:
                    target_dotted = node.module

                if self._record_ambiguous_import_if_needed(
                    target_dotted, rel_path, node.lineno, index, diagnostics
                ):
                    continue

                target_mod = index.modules_by_dotted.get(target_dotted) if target_dotted else None
                target_ns_pkg = (
                    index.packages_by_dotted.get(target_dotted)
                    if target_dotted and target_mod is None
                    else None
                )
                if target_mod is None and target_ns_pkg is None:
                    for alias in node.names:
                        external_names.add(alias.asname or alias.name)
                    cat = (
                        DiagnosticCategory.UNRESOLVED_IMPORT
                        if node.level > 0
                        else DiagnosticCategory.EXTERNAL_IMPORT
                    )
                    diagnostics.append(
                        ParseDiagnostic(
                            category=cat,
                            file_path=rel_path,
                            line=node.lineno,
                            message=f"External or unresolved import from: {'.' * node.level}{node.module or ''}",
                        )
                    )
                    continue

                if target_mod is None and target_ns_pkg is not None:
                    for alias in node.names:
                        local_name = alias.asname or alias.name
                        if alias.name == "*":
                            diagnostics.append(
                                ParseDiagnostic(
                                    category=DiagnosticCategory.UNRESOLVED_IMPORT,
                                    file_path=rel_path,
                                    line=node.lineno,
                                    message=f"Wildcard import from namespace package '{target_dotted}' cannot be resolved statically.",
                                )
                            )
                            continue
                        sub_mod_dotted = f"{target_dotted}.{alias.name}" if target_dotted else alias.name
                        if self._record_ambiguous_import_if_needed(
                            sub_mod_dotted, rel_path, node.lineno, index, diagnostics
                        ):
                            continue
                        sub_mod = index.modules_by_dotted.get(sub_mod_dotted)
                        if sub_mod is not None:
                            raw_edges.append(
                                {
                                    "source": indexed_mod.file_node_id,
                                    "target": sub_mod.file_node_id,
                                    "kind": "imports",
                                    "evidence_file": rel_path,
                                    "evidence_line": node.lineno,
                                    "confidence": "static",
                                }
                            )
                            bindings[local_name] = sub_mod.file_node_id
                        elif sub_mod_dotted in index.packages_by_dotted:
                            raw_edges.append(
                                {
                                    "source": indexed_mod.file_node_id,
                                    "target": index.packages_by_dotted[sub_mod_dotted],
                                    "kind": "imports",
                                    "evidence_file": rel_path,
                                    "evidence_line": node.lineno,
                                    "confidence": "static",
                                }
                            )
                        else:
                            diagnostics.append(
                                ParseDiagnostic(
                                    category=DiagnosticCategory.UNRESOLVED_IMPORT,
                                    file_path=rel_path,
                                    line=node.lineno,
                                    message=f"Submodule '{alias.name}' not found in namespace package '{target_dotted}'.",
                                )
                            )
                    continue

                for alias in node.names:
                    local_name = alias.asname or alias.name
                    if alias.name == "*":
                        raw_edges.append(
                            {
                                "source": indexed_mod.file_node_id,
                                "target": target_mod.file_node_id,
                                "kind": "imports",
                                "evidence_file": rel_path,
                                "evidence_line": node.lineno,
                                "confidence": "static",
                            }
                        )
                        for sym_name, sym_id in target_mod.top_level_symbols.items():
                            bindings.setdefault(sym_name, sym_id)
                        continue

                    sym_target = target_mod.top_level_symbols.get(alias.name)
                    if sym_target is not None:
                        raw_edges.append(
                            {
                                "source": indexed_mod.file_node_id,
                                "target": sym_target,
                                "kind": "imports",
                                "evidence_file": rel_path,
                                "evidence_line": node.lineno,
                                "confidence": "static",
                            }
                        )
                        bindings[local_name] = sym_target
                        continue

                    sub_mod_dotted = f"{target_dotted}.{alias.name}" if target_dotted else alias.name
                    if self._record_ambiguous_import_if_needed(
                        sub_mod_dotted, rel_path, node.lineno, index, diagnostics
                    ):
                        continue
                    sub_mod = index.modules_by_dotted.get(sub_mod_dotted)
                    if sub_mod is not None:
                        raw_edges.append(
                            {
                                "source": indexed_mod.file_node_id,
                                "target": sub_mod.file_node_id,
                                "kind": "imports",
                                "evidence_file": rel_path,
                                "evidence_line": node.lineno,
                                "confidence": "static",
                            }
                        )
                        bindings[local_name] = sub_mod.file_node_id
                    else:
                        diagnostics.append(
                            ParseDiagnostic(
                                category=DiagnosticCategory.UNRESOLVED_IMPORT,
                                file_path=rel_path,
                                line=node.lineno,
                                message=f"Symbol '{alias.name}' not found in module '{target_dotted}'.",
                            )
                        )

        return bindings, external_names

    @staticmethod
    def _record_ambiguous_import_if_needed(
        dotted_name: str | None,
        rel_path: str,
        line: int,
        index: PythonSymbolIndex,
        diagnostics: list[ParseDiagnostic],
    ) -> bool:
        if not dotted_name or not index.is_module_ambiguous(dotted_name):
            return False
        candidate_paths = ", ".join(c.file_path for c in index.module_candidates(dotted_name))
        diagnostics.append(
            ParseDiagnostic(
                category=DiagnosticCategory.UNRESOLVED_IMPORT,
                file_path=rel_path,
                line=line,
                message=f"Ambiguous import '{dotted_name}' matches multiple candidates: {candidate_paths}",
            )
        )
        return True

    def _extract_inheritance_and_calls(
        self,
        body: list[ast.stmt],
        indexed_mod: IndexedModule,
        owner_class: IndexedClass | None,
        class_prefix: str,
        func_prefix: str,
        index: PythonSymbolIndex,
        module_import_bindings: dict[str, dict[str, str]],
        external_bindings: set[str],
        raw_edges: list[dict[str, Any]],
        diagnostics: list[ParseDiagnostic],
    ) -> tuple[int, int]:
        resolved_calls = 0
        unresolved_calls = 0
        rel_path = indexed_mod.file_path
        bindings = module_import_bindings.get(rel_path, {})

        for stmt in body:
            if isinstance(stmt, ast.ClassDef):
                cls_path = f"{class_prefix}.{stmt.name}" if class_prefix else stmt.name
                cls_node_id = f"{rel_path}::{cls_path}"
                cls_info = index.classes_by_node_id.get(cls_node_id)

                if cls_info is not None:
                    for base_name in cls_info.base_names:
                        base_id = index._resolve_class_ref(indexed_mod, bindings, base_name)
                        if base_id is not None:
                            raw_edges.append(
                                {
                                    "source": cls_node_id,
                                    "target": base_id,
                                    "kind": "inherits",
                                    "evidence_file": rel_path,
                                    "evidence_line": stmt.lineno,
                                    "confidence": "static",
                                }
                            )

                r_sub, u_sub = self._extract_inheritance_and_calls(
                    body=stmt.body,
                    indexed_mod=indexed_mod,
                    owner_class=cls_info,
                    class_prefix=cls_path,
                    func_prefix="",
                    index=index,
                    module_import_bindings=module_import_bindings,
                    external_bindings=external_bindings,
                    raw_edges=raw_edges,
                    diagnostics=diagnostics,
                )
                resolved_calls += r_sub
                unresolved_calls += u_sub

            elif isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
                if owner_class is not None and not func_prefix:
                    caller_id = f"{rel_path}::{owner_class.qualified_path}.{stmt.name}"
                    next_func_prefix = f"{owner_class.qualified_path}.{stmt.name}"
                else:
                    fn_path = f"{func_prefix}.{stmt.name}" if func_prefix else stmt.name
                    caller_id = f"{rel_path}::{fn_path}"
                    next_func_prefix = fn_path

                local_var_types = self._collect_local_var_types(stmt, indexed_mod, bindings, index)
                for call_node in self._iter_direct_calls(stmt.body):
                    status, target_id, confidence = self._resolve_call(
                        call_node=call_node,
                        indexed_mod=indexed_mod,
                        owner_class=owner_class,
                        bindings=bindings,
                        local_var_types=local_var_types,
                        external_bindings=external_bindings,
                        index=index,
                        module_import_bindings=module_import_bindings,
                    )
                    if status == "RESOLVED" and target_id is not None:
                        raw_edges.append(
                            {
                                "source": caller_id,
                                "target": target_id,
                                "kind": "calls",
                                "evidence_file": rel_path,
                                "evidence_line": call_node.lineno,
                                "confidence": confidence or "static",
                            }
                        )
                        resolved_calls += 1
                    elif status == "EXTERNAL":
                        diagnostics.append(
                            ParseDiagnostic(
                                category=DiagnosticCategory.EXTERNAL_CALL,
                                file_path=rel_path,
                                line=call_node.lineno,
                                message=f"External/builtin call skipped: {ast.unparse(call_node.func)}",
                            )
                        )
                    else:
                        diagnostics.append(
                            ParseDiagnostic(
                                category=DiagnosticCategory.UNRESOLVED_CALL,
                                file_path=rel_path,
                                line=call_node.lineno,
                                message=f"Unresolved call: {ast.unparse(call_node.func)}",
                            )
                        )
                        unresolved_calls += 1

                r_sub, u_sub = self._extract_inheritance_and_calls(
                    body=stmt.body,
                    indexed_mod=indexed_mod,
                    owner_class=None,
                    class_prefix=class_prefix,
                    func_prefix=next_func_prefix,
                    index=index,
                    module_import_bindings=module_import_bindings,
                    external_bindings=external_bindings,
                    raw_edges=raw_edges,
                    diagnostics=diagnostics,
                )
                resolved_calls += r_sub
                unresolved_calls += u_sub

        return resolved_calls, unresolved_calls

    def _resolve_call(
        self,
        call_node: ast.Call,
        indexed_mod: IndexedModule,
        owner_class: IndexedClass | None,
        bindings: dict[str, str],
        local_var_types: dict[str, str],
        external_bindings: set[str],
        index: PythonSymbolIndex,
        module_import_bindings: dict[str, dict[str, str]],
    ) -> tuple[str, str | None, str | None]:
        func = call_node.func

        if isinstance(func, ast.Name):
            name = func.id
            target_id = indexed_mod.top_level_symbols.get(name) or bindings.get(name)
            if target_id is not None:
                if target_id in index.classes_by_node_id:
                    init_target = index.find_class_init_or_node(target_id)
                    return "RESOLVED", init_target, "static"
                return "RESOLVED", target_id, "static"
            if name in BUILTIN_NAMES or name in external_bindings:
                return "EXTERNAL", None, None
            return "UNRESOLVED", None, None

        if isinstance(func, ast.Attribute) and isinstance(func.value, ast.Name):
            recv = func.value.id
            attr = func.attr

            if recv in {"self", "cls"} and owner_class is not None:
                if attr in owner_class.methods:
                    return "RESOLVED", owner_class.methods[attr], "static"
                inherited_id = index.find_method_in_hierarchy(
                    owner_class.node_id, attr, module_import_bindings
                )
                if inherited_id is not None:
                    return "RESOLVED", inherited_id, "inferred_local"
                return "UNRESOLVED", None, None

            bound_target = bindings.get(recv)
            if bound_target and bound_target in index.modules_by_file:
                target_mod = index.modules_by_file[bound_target]
                sym_id = target_mod.top_level_symbols.get(attr)
                if sym_id is not None:
                    if sym_id in index.classes_by_node_id:
                        return "RESOLVED", index.find_class_init_or_node(sym_id), "static"
                    return "RESOLVED", sym_id, "static"

            if bound_target and bound_target in index.classes_by_node_id:
                method_id = index.find_method_in_hierarchy(
                    bound_target, attr, module_import_bindings
                )
                if method_id is not None:
                    return "RESOLVED", method_id, "static"

            var_class_id = local_var_types.get(recv)
            if var_class_id is not None:
                method_id = index.find_method_in_hierarchy(
                    var_class_id, attr, module_import_bindings
                )
                if method_id is not None:
                    return "RESOLVED", method_id, "inferred_local"

            if recv in external_bindings:
                return "EXTERNAL", None, None

        elif isinstance(func, ast.Attribute):
            full_name = self._expr_to_name(func)
            if full_name and "." in full_name:
                recv_path, attr = full_name.rsplit(".", 1)
                bound_target = bindings.get(recv_path)
                if bound_target and bound_target in index.modules_by_file:
                    target_mod = index.modules_by_file[bound_target]
                    sym_id = target_mod.top_level_symbols.get(attr)
                    if sym_id is not None:
                        if sym_id in index.classes_by_node_id:
                            return "RESOLVED", index.find_class_init_or_node(sym_id), "static"
                        return "RESOLVED", sym_id, "static"

        return "UNRESOLVED", None, None

    @staticmethod
    def _collect_local_var_types(
        fn_node: ast.FunctionDef | ast.AsyncFunctionDef,
        indexed_mod: IndexedModule,
        bindings: dict[str, str],
        index: PythonSymbolIndex,
    ) -> dict[str, str]:
        """Collect explicit parameter annotations and direct constructor variable assignments."""
        var_types: dict[str, str] = {}

        def resolve_cls(type_name: str | None) -> str | None:
            if not type_name:
                return None
            return index._resolve_class_ref(indexed_mod, bindings, type_name)

        all_args = list(fn_node.args.posonlyargs) + list(fn_node.args.args) + list(fn_node.args.kwonlyargs)
        for arg in all_args:
            if arg.annotation is not None:
                cls_id = resolve_cls(PythonSourceParser._expr_to_name(arg.annotation))
                if cls_id:
                    var_types[arg.arg] = cls_id

        for node in PythonSourceParser._iter_direct_statements(fn_node.body):
            if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
                cls_id = resolve_cls(PythonSourceParser._expr_to_name(node.annotation))
                if cls_id:
                    var_types[node.target.id] = cls_id
            elif isinstance(node, ast.Assign) and isinstance(node.value, ast.Call):
                if isinstance(node.value.func, ast.Name):
                    cls_id = resolve_cls(node.value.func.id)
                    if cls_id:
                        for tgt in node.targets:
                            if isinstance(tgt, ast.Name):
                                var_types[tgt.id] = cls_id

        return var_types

    @staticmethod
    def _iter_direct_statements(body: list[ast.stmt]):
        for stmt in body:
            yield stmt
            if not isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                for child in ast.iter_child_nodes(stmt):
                    if isinstance(child, ast.stmt) and not isinstance(
                        child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)
                    ):
                        yield from PythonSourceParser._iter_direct_statements([child])

    @staticmethod
    def _iter_direct_calls(body: list[ast.stmt]):
        stack: list[ast.AST] = list(body)
        while stack:
            node = stack.pop(0)
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                continue
            if isinstance(node, ast.Call):
                yield node
            stack.extend(ast.iter_child_nodes(node))

    @staticmethod
    def _is_valid_package_segment(dir_path: Path) -> bool:
        name = dir_path.name
        if not name or name in IGNORED_DIRS or keyword.iskeyword(name) or not name.isidentifier():
            return False
        if (dir_path / "__init__.py").is_file():
            return True
        # Standard PEP 517/621 'src/' layout or project-manifest container acts as source root
        if name == "src":
            return False
        if any((dir_path / marker).is_file() for marker in ("pyproject.toml", "setup.py", "setup.cfg")):
            return False
        return True

    @staticmethod
    def _normalize_source_roots(
        root: Path,
        source_roots: list[Path | str] | None,
    ) -> tuple[Path, ...]:
        if not source_roots:
            return ()
        root_resolved = root.resolve()
        normalized: list[Path] = []
        for candidate in source_roots:
            raw = Path(candidate) if not isinstance(candidate, Path) else candidate
            resolved = raw.resolve() if raw.is_absolute() else (root_resolved / raw).resolve()
            if resolved != root_resolved and resolved.is_relative_to(root_resolved) and resolved.is_dir():
                normalized.append(resolved)
        return tuple(dict.fromkeys(normalized))

    @staticmethod
    def _resolve_module_identity(
        root: Path,
        py_file: Path,
        rel_path: str,
        source_roots: tuple[Path, ...] = (),
    ) -> tuple[list[str], str, bool]:
        pkg_parts: list[str] = []
        cursor = py_file.parent.resolve()
        root_resolved = root.resolve()
        stop_roots = set(source_roots)

        # Walk upward across both regular (__init__.py) and PEP 420 namespace package directories.
        while cursor != root_resolved and cursor not in stop_roots and cursor.is_relative_to(root_resolved):
            if not PythonSourceParser._is_valid_package_segment(cursor):
                break
            pkg_parts.insert(0, cursor.name)
            cursor = cursor.parent

        is_pkg_init = py_file.name == "__init__.py" and bool(pkg_parts)
        if is_pkg_init:
            return pkg_parts, ".".join(pkg_parts), True
        if pkg_parts:
            return pkg_parts, ".".join(pkg_parts + [py_file.stem]), False

        # Standalone scripts directly under source root or wrapped by a non-package directory
        stem = py_file.stem if py_file.suffix == ".py" else py_file.name
        return [], stem, False

    @staticmethod
    def _expr_to_name(expr: ast.expr) -> str | None:
        if isinstance(expr, ast.Name):
            return expr.id
        if isinstance(expr, ast.Attribute):
            parent = PythonSourceParser._expr_to_name(expr.value)
            return f"{parent}.{expr.attr}" if parent else None
        return None

    @staticmethod
    def _is_inside_ignored_dir(root: Path, path: Path) -> bool:
        rel = path.resolve().relative_to(root.resolve())
        return any(part in IGNORED_DIRS for part in rel.parts[:-1])

    @staticmethod
    def _to_posix_rel(root: Path, target: Path) -> str:
        return target.resolve().relative_to(root.resolve()).as_posix()

    @staticmethod
    def _count_lines(source: str) -> int:
        if not source:
            return 1
        lines = source.splitlines()
        return max(1, len(lines))

    @staticmethod
    def _deduplicate_edges(raw_edges: list[dict[str, Any]]) -> list[dict[str, Any]]:
        unique: dict[tuple[Any, ...], dict[str, Any]] = {}
        for edge in raw_edges:
            key = (
                edge["source"],
                edge["target"],
                edge["kind"],
                edge.get("evidence_file"),
                edge.get("evidence_line"),
            )
            unique.setdefault(key, edge)
        return list(unique.values())
