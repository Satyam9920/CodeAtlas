"""Orchestration service connecting FastAPI contracts to PythonSourceParser and NetworkX engine."""

from __future__ import annotations

import copy
import logging
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from app.api.schemas import AnalyzeRequest, FilterRequest, ImpactRequest, MetricsRequest, ReportRequest, CyclesRequest
from app.config import Settings, get_settings
from app.graph import (
    DEPENDENCY_EDGE_KINDS,
    GraphConflictError,
    GraphValidationError,
    analyze_change_impact,
    compute_metrics,
    default_node_kinds_for_edge_kind,
    detect_cycles,
    filter_graph,
    normalize_and_merge,
)
from app.parsers import DiagnosticCategory, PythonSourceParser
from app.parsers.python_ast_parser import IGNORED_DIRS

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_DIR = REPO_ROOT / "shared" / "graph-schema"
if str(SCHEMA_DIR) not in sys.path:
    sys.path.insert(0, str(SCHEMA_DIR))

from validator import validate_graph_document  # noqa: E402

logger = logging.getLogger("codeatlas.python_service")

_WARNING_CATEGORIES = frozenset(
    {
        DiagnosticCategory.MALFORMED_FILE,
        DiagnosticCategory.UNRESOLVED_CALL,
        DiagnosticCategory.UNRESOLVED_IMPORT,
        DiagnosticCategory.MISSING_INPUT,
    }
)


def validate_graph_or_422(graph: dict[str, Any]) -> None:
    """Validate a graph document against graph.v1.schema.json and semantic rules."""
    errors = validate_graph_document(graph)
    if errors:
        raise HTTPException(status_code=422, detail=f"Invalid graph document: {errors[0]}")


def analyze_repository_payload(
    request: AnalyzeRequest,
    *,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Parse Python sources (via files or workspace), merge optional Java graph, and compute analytics."""
    active_settings = settings or get_settings()
    has_workspace = request.workspace_path is not None
    has_py_files = bool(request.python_files)

    if has_workspace and has_py_files:
        raise HTTPException(
            status_code=400,
            detail="Provide either 'workspace_path' or 'python_files', not both.",
        )

    if not has_workspace and not has_py_files and request.java_graph is None:
        raise HTTPException(
            status_code=400,
            detail="At least one of 'workspace_path', 'python_files', or 'java_graph' must be provided.",
        )

    documents_to_merge: list[dict[str, Any]] = []
    has_java_content = False
    if request.java_graph is not None:
        prepared_java = _prepare_java_graph(
            request.java_graph,
            request=request,
            has_python_inputs=has_workspace or has_py_files,
        )
        if prepared_java is not None:
            documents_to_merge.append(prepared_java)
            has_java_content = True

    warnings: list[dict[str, Any]] = []
    parsed_py_files = 0
    failed_py_files = 0
    unsupported_skipped = 0
    resolved_py_calls = 0
    unresolved_py_calls = 0

    parser = PythonSourceParser()
    project_name = (request.project_name or request.project_id).strip()
    py_parse_ms = 0.0

    if has_workspace:
        assert request.workspace_path is not None
        py_parse_t0 = time.perf_counter()
        py_result, ws_warnings, ws_unsupported = _parse_workspace_directory(
            parser=parser,
            workspace_path=request.workspace_path,
            settings=active_settings,
            project_id=request.project_id,
            project_name=project_name,
            has_java_content=has_java_content,
        )
        py_parse_ms = (time.perf_counter() - py_parse_t0) * 1000.0
        warnings.extend(ws_warnings)
        unsupported_skipped = ws_unsupported
        if py_result is not None:
            parsed_py_files = py_result.parsed_file_count
            failed_py_files = py_result.failed_file_count
            resolved_py_calls = py_result.resolved_call_count
            unresolved_py_calls = py_result.unresolved_call_count
            warnings.extend(_extract_parser_warnings(py_result))
            if py_result.parsed_file_count > 0 or not has_java_content:
                documents_to_merge.append(py_result.graph)

    elif has_py_files:
        py_parse_t0 = time.perf_counter()
        py_result = _parse_submitted_python_files(
            parser=parser,
            request=request,
            project_name=project_name,
        )
        py_parse_ms = (time.perf_counter() - py_parse_t0) * 1000.0
        parsed_py_files = py_result.parsed_file_count
        failed_py_files = py_result.failed_file_count
        resolved_py_calls = py_result.resolved_call_count
        unresolved_py_calls = py_result.unresolved_call_count
        warnings.extend(_extract_parser_warnings(py_result))
        if py_result.parsed_file_count > 0 or not has_java_content:
            documents_to_merge.append(py_result.graph)

    if parsed_py_files == 0 and failed_py_files > 0 and not has_java_content:
        raise HTTPException(
            status_code=422,
            detail="All Python source files failed syntax parsing.",
        )

    if not documents_to_merge:
        raise HTTPException(
            status_code=400,
            detail="No supported source files or graph entities were found to analyze.",
        )

    try:
        graph_build_t0 = time.perf_counter()
        unified_graph = normalize_and_merge(
            documents=documents_to_merge,
            project_id=request.project_id,
            project_name=project_name,
        )
        graph_build_ms = (time.perf_counter() - graph_build_t0) * 1000.0
    except GraphValidationError as exc:
        raise HTTPException(status_code=422, detail=f"Graph validation failed: {exc}") from exc
    except GraphConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    try:
        initial_metrics_t0 = time.perf_counter()
        metrics_payload = compute_metrics(
            unified_graph,
            edge_kind=request.edge_kind,
            node_kinds=default_node_kinds_for_edge_kind(request.edge_kind),
        )
        initial_metrics_ms = (time.perf_counter() - initial_metrics_t0) * 1000.0
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    parse_errors = [
        item for item in warnings if item["category"] == DiagnosticCategory.MALFORMED_FILE.value
    ]

    logger.info(
        "Analyzed project_id=%s run_id=%s nodes=%d edges=%d cycles=%d warnings=%d py_parse_ms=%.2f graph_build_ms=%.2f initial_metrics_ms=%.2f",
        request.project_id,
        request.run_id,
        len(unified_graph["nodes"]),
        len(unified_graph["edges"]),
        len(metrics_payload["cycles"]),
        len(warnings),
        py_parse_ms,
        graph_build_ms,
        initial_metrics_ms,
    )

    return {
        "schema_version": unified_graph["schema_version"],
        "project_id": request.project_id,
        "run_id": request.run_id,
        "project_metadata": unified_graph["project_metadata"],
        "nodes": unified_graph["nodes"],
        "edges": unified_graph["edges"],
        "graph": unified_graph,
        "cycles": metrics_payload["cycles"],
        "node_metrics": metrics_payload["node_metrics"],
        "summary": metrics_payload["summary"],
        "diagnostics": {
            "python_parse_errors": parse_errors,
            "warnings": warnings,
            "parsed_python_files": parsed_py_files,
            "failed_python_files": failed_py_files,
            "unsupported_files_skipped": unsupported_skipped,
            "resolved_python_calls": resolved_py_calls,
            "unresolved_python_calls": unresolved_py_calls,
        },
        "caveat": metrics_payload["caveat"],
    }


def run_metrics(request: MetricsRequest) -> dict[str, Any]:
    """Compute structural coupling metrics and cycles for a validated graph."""
    validate_graph_or_422(request.graph)
    try:
        node_kinds = (
            tuple(request.node_kinds)
            if request.node_kinds is not None
            else default_node_kinds_for_edge_kind(request.edge_kind)
        )
        return compute_metrics(
            request.graph,
            edge_kind=request.edge_kind,
            node_kinds=node_kinds,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def run_cycles(request: CyclesRequest) -> dict[str, Any]:
    """Detect strongly connected dependency cycles for a validated graph."""
    validate_graph_or_422(request.graph)
    selected_kinds = _validate_dependency_edge_kinds(request.edge_kinds)
    try:
        cycles = detect_cycles(request.graph, edge_kinds=selected_kinds)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "project_id": request.graph.get("project_id"),
        "edge_kinds": selected_kinds,
        "cycle_count": len(cycles),
        "cycles": cycles,
    }


def run_impact(
    request: ImpactRequest,
    *,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Compute reverse-dependency BFS Potential Impact Set for a target node."""
    validate_graph_or_422(request.graph)
    selected_kinds = _validate_dependency_edge_kinds(request.edge_kinds)
    _validate_max_hops(request.max_hops, settings=settings)
    try:
        return analyze_change_impact(
            request.graph,
            target_node_id=request.target_node_id,
            max_hops=request.max_hops,
            edge_kinds=selected_kinds,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def run_filter(request: FilterRequest) -> dict[str, Any]:
    """Return a non-mutating filtered view of a validated graph."""
    validate_graph_or_422(request.graph)
    try:
        return filter_graph(
            request.graph,
            languages=request.languages,
            node_kinds=request.node_kinds,
            edge_kinds=request.edge_kinds,
            file_path=request.file_path,
            search=request.search,
            focus_node_id=request.focus_node_id,
            depth=request.depth,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def run_report(
    request: ReportRequest,
    *,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Compile summary metrics, cycles, dependency edges, and optional impact report."""
    validate_graph_or_422(request.graph)
    try:
        metrics_payload = compute_metrics(
            request.graph,
            edge_kind=request.edge_kind,
            node_kinds=default_node_kinds_for_edge_kind(request.edge_kind),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    impact_payload: dict[str, Any] | None = None
    if request.target_node_id:
        _validate_max_hops(request.max_hops, settings=settings)
        try:
            impact_payload = analyze_change_impact(
                request.graph,
                target_node_id=request.target_node_id,
                max_hops=request.max_hops,
                edge_kinds=(request.edge_kind,),
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    dependency_edges = [
        e for e in request.graph.get("edges", []) if e["kind"] == request.edge_kind
    ]

    return {
        "schema_version": request.graph.get("schema_version", "1.0.0"),
        "project_id": request.graph.get("project_id"),
        "project_metadata": request.graph.get("project_metadata", {}),
        "summary": metrics_payload["summary"],
        "cycles": metrics_payload["cycles"],
        "node_metrics": metrics_payload["node_metrics"],
        "dependencies": dependency_edges,
        "impact": impact_payload,
        "caveat": metrics_payload["caveat"],
    }


def _validate_max_hops(
    max_hops: int | None,
    *,
    settings: Settings | None = None,
) -> None:
    if max_hops is None:
        return
    if max_hops < 0:
        raise HTTPException(
            status_code=400,
            detail="max_hops must be >= 0 or null for unlimited traversal.",
        )
    active_settings = settings or get_settings()
    max_allowed_hops = max(0, active_settings.max_impact_hops)
    if max_hops > max_allowed_hops:
        raise HTTPException(
            status_code=400,
            detail=f"max_hops ({max_hops}) exceeds configured maximum ({max_allowed_hops}).",
        )


def _validate_dependency_edge_kinds(edge_kinds: list[str]) -> list[str]:
    if not edge_kinds:
        raise HTTPException(
            status_code=400,
            detail=f"At least one dependency edge kind is required. Allowed: {sorted(DEPENDENCY_EDGE_KINDS)}",
        )
    unknown = sorted(set(edge_kinds) - DEPENDENCY_EDGE_KINDS)
    if unknown:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported dependency edge kind(s): {unknown}. Allowed: {sorted(DEPENDENCY_EDGE_KINDS)}",
        )
    return sorted(set(edge_kinds))


def _prepare_java_graph(
    java_graph: dict[str, Any],
    *,
    request: AnalyzeRequest,
    has_python_inputs: bool,
) -> dict[str, Any] | None:
    nodes = java_graph.get("nodes")
    edges = java_graph.get("edges")
    if not isinstance(nodes, list) or not isinstance(edges, list):
        raise HTTPException(
            status_code=422,
            detail="java_graph must contain 'nodes' and 'edges' arrays.",
        )

    if len(nodes) == 0:
        if edges:
            raise HTTPException(
                status_code=422,
                detail="java_graph contains edges but no nodes.",
            )
        if has_python_inputs:
            return None
        raise HTTPException(
            status_code=422,
            detail="java_graph contains no nodes and no Python sources were provided.",
        )

    prepared = copy.deepcopy(java_graph)
    prepared.setdefault("schema_version", request.schema_version)
    prepared.setdefault("project_id", f"{request.project_id}-java")
    prepared.setdefault(
        "project_metadata",
        {
            "name": request.project_name or request.project_id,
            "languages": ["java"],
            "source_type": "zip",
        },
    )
    return prepared


def _resolve_confined_workspace_root(
    workspace_path: str,
    settings: Settings,
) -> tuple[Path, Path]:
    if not settings.allow_workspace_path:
        raise HTTPException(
            status_code=403,
            detail="Workspace directory analysis is disabled.",
        )
    if not settings.allowed_workspace_root:
        raise HTTPException(
            status_code=403,
            detail="Workspace directory analysis requires a configured allowed root.",
        )

    allowed_root = Path(settings.allowed_workspace_root).resolve(strict=False)
    if not allowed_root.exists() or not allowed_root.is_dir():
        raise HTTPException(
            status_code=403,
            detail="Configured workspace root directory is unavailable.",
        )

    raw_path = Path(workspace_path)
    if any(part == ".." for part in raw_path.parts):
        raise HTTPException(
            status_code=403,
            detail="Workspace path traversal is not permitted.",
        )

    candidate = raw_path if raw_path.is_absolute() else (allowed_root / raw_path)
    if candidate.is_symlink():
        raise HTTPException(
            status_code=403,
            detail="Workspace path cannot reference a symbolic link.",
        )
    root_resolved = candidate.resolve(strict=False)
    if not root_resolved.is_relative_to(allowed_root):
        raise HTTPException(
            status_code=403,
            detail="Workspace path is outside the configured allowed root.",
        )
    if not root_resolved.exists() or not root_resolved.is_dir():
        raise HTTPException(
            status_code=400,
            detail="Workspace directory does not exist or is not a directory.",
        )
    return allowed_root, root_resolved


def _parse_workspace_directory(
    *,
    parser: PythonSourceParser,
    workspace_path: str,
    settings: Settings,
    project_id: str,
    project_name: str,
    has_java_content: bool,
) -> tuple[Any | None, list[dict[str, Any]], int]:
    allowed_root, root_resolved = _resolve_confined_workspace_root(workspace_path, settings)
    py_files: list[Path] = []
    unsupported_warnings: list[dict[str, Any]] = []

    for candidate in sorted(root_resolved.rglob("*"), key=lambda p: p.as_posix()):
        if candidate.is_symlink() or _has_symlink_ancestor(candidate, root_resolved):
            continue
        candidate_resolved = candidate.resolve(strict=False)
        if not candidate_resolved.is_relative_to(root_resolved) or not candidate_resolved.is_relative_to(allowed_root):
            continue
        if not candidate_resolved.is_file():
            continue
        if _is_ignored_workspace_path(root_resolved, candidate_resolved):
            continue
        rel = candidate_resolved.relative_to(root_resolved).as_posix()
        suffix = candidate_resolved.suffix.lower()
        if suffix == ".py":
            py_files.append(candidate_resolved)
        elif suffix != ".java":
            unsupported_warnings.append(
                {
                    "category": "UNSUPPORTED_FILE",
                    "file_path": rel,
                    "line": None,
                    "message": f"Skipped unsupported file extension '{suffix or '<none>'}' during static analysis.",
                }
            )

    if not py_files:
        if has_java_content:
            return None, unsupported_warnings, len(unsupported_warnings)
        raise HTTPException(
            status_code=400,
            detail="No supported Python source files found in workspace.",
        )

    result = parser.parse_files(
        project_root=root_resolved,
        py_files=py_files,
        project_id=project_id,
        project_name=project_name,
        source_type="zip",
    )
    return result, unsupported_warnings, len(unsupported_warnings)


def _parse_submitted_python_files(
    *,
    parser: PythonSourceParser,
    request: AnalyzeRequest,
    project_name: str,
) -> Any:
    with tempfile.TemporaryDirectory(prefix="codeatlas-py-") as tmp_dir:
        tmp_root = Path(tmp_dir).resolve()
        written_paths: list[Path] = []
        for item in request.python_files:
            dest = (tmp_root / item.file_path).resolve()
            if not dest.is_relative_to(tmp_root):
                raise HTTPException(status_code=400, detail="Invalid Python relative file path.")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(item.content, encoding="utf-8")
            written_paths.append(dest)

        return parser.parse_files(
            project_root=tmp_root,
            py_files=written_paths,
            project_id=request.project_id,
            project_name=project_name,
            source_type="zip",
        )


def _extract_parser_warnings(py_result: Any) -> list[dict[str, Any]]:
    warnings: list[dict[str, Any]] = []
    for diag in py_result.diagnostics:
        if diag.category in _WARNING_CATEGORIES:
            warnings.append(
                {
                    "category": diag.category.value,
                    "file_path": diag.file_path,
                    "line": diag.line,
                    "message": diag.message,
                }
            )
    return warnings


def _is_ignored_workspace_path(root: Path, file_path: Path) -> bool:
    rel_parts = file_path.relative_to(root).parts[:-1]
    return any(part in IGNORED_DIRS for part in rel_parts)


def _has_symlink_ancestor(path: Path, stop_root: Path) -> bool:
    cursor = path.parent
    while cursor != stop_root and cursor.is_relative_to(stop_root):
        if cursor.is_symlink():
            return True
        cursor = cursor.parent
    return False
