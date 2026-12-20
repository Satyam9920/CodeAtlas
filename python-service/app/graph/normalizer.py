"""Cross-language graph normalization and merging for CodeAtlas v1 graph documents."""

from __future__ import annotations

import copy
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_DIR = REPO_ROOT / "shared" / "graph-schema"
if str(SCHEMA_DIR) not in sys.path:
    sys.path.insert(0, str(SCHEMA_DIR))

from validator import validate_graph_document  # noqa: E402

SCHEMA_VERSION = "1.0.0"
DEPENDENCY_EDGE_PRIORITY = ("imports", "inherits", "implements", "calls")
DEPENDENCY_CONTRIBUTING_KINDS = frozenset(DEPENDENCY_EDGE_PRIORITY)
FILE_OWNED_NODE_KINDS = frozenset({"file", "module", "class", "interface", "function", "method"})
CONFIDENCE_RANK = {"static": 2, "inferred_local": 1, "unresolved_external": 0}


class GraphValidationError(ValueError):
    """Raised when an incoming or normalized graph document fails schema/semantic validation."""

    def __init__(self, errors: list[str]) -> None:
        self.errors = errors
        super().__init__("; ".join(errors))


class GraphConflictError(ValueError):
    """Raised when two merged nodes share an ID with conflicting core definitions."""


def normalize_and_merge(
    documents: list[dict[str, Any]],
    project_id: str | None = None,
    project_name: str | None = None,
    validate_inputs: bool = True,
) -> dict[str, Any]:
    """Validate, merge, deduplicate, and derive normalized depends_on edges across graph documents.

    Preserves all raw AST edges and never fabricates cross-language or wildcard-package edges.
    """
    if not documents:
        raise ValueError("At least one graph document is required for normalization.")

    if validate_inputs:
        for idx, doc in enumerate(documents):
            errors = validate_graph_document(doc)
            if errors:
                raise GraphValidationError(
                    [f"Input document[{idx}] invalid: {err}" for err in errors]
                )

    first_meta = documents[0].get("project_metadata", {})
    target_project_id = (project_id or documents[0]["project_id"]).strip()
    target_name = (project_name or first_meta.get("name") or target_project_id).strip()
    target_project_node_id = f"project::{target_project_id}"

    source_project_node_ids: set[str] = set()
    for doc in documents:
        source_project_node_ids.add(f"project::{doc['project_id']}")
        for node in doc["nodes"]:
            if node["kind"] == "project":
                source_project_node_ids.add(node["id"])

    merged_nodes: dict[str, dict[str, Any]] = {
        target_project_node_id: {
            "id": target_project_node_id,
            "name": target_project_id,
            "kind": "project",
            "language": "system",
            "file_path": None,
            "start_line": None,
            "end_line": None,
        }
    }
    raw_edges: list[dict[str, Any]] = []

    for doc in documents:
        for node in doc["nodes"]:
            if node["kind"] == "project":
                continue
            normalized_node = _normalize_node(node)
            node_id = normalized_node["id"]
            if node_id in merged_nodes:
                merged_nodes[node_id] = _reconcile_duplicate_node(
                    merged_nodes[node_id], normalized_node
                )
            else:
                merged_nodes[node_id] = normalized_node

        for edge in doc["edges"]:
            remapped = _normalize_edge(edge, source_project_node_ids, target_project_node_id)
            raw_edges.append(remapped)

    dedup_raw_edges = _deduplicate_edges(raw_edges)
    derived_depends_on = _derive_depends_on_edges(merged_nodes, dedup_raw_edges)
    all_edges = _deduplicate_edges(dedup_raw_edges + derived_depends_on)

    languages = _collect_languages(documents, merged_nodes)
    file_count = sum(1 for n in merged_nodes.values() if n["kind"] == "file")
    source_type = first_meta.get("source_type", "fixture")

    unified = {
        "schema_version": SCHEMA_VERSION,
        "project_id": target_project_id,
        "project_metadata": {
            "name": target_name,
            "languages": languages,
            "source_type": source_type,
            "file_count": file_count,
            "notes": "Normalized unified graph (raw AST edges preserved + file-level depends_on projection).",
        },
        "nodes": list(merged_nodes.values()),
        "edges": all_edges,
    }

    out_errors = validate_graph_document(unified)
    if out_errors:
        raise GraphValidationError(out_errors)

    return unified


def _normalize_node(node: dict[str, Any]) -> dict[str, Any]:
    cleaned: dict[str, Any] = {
        "id": node["id"],
        "name": node["name"],
        "kind": node["kind"],
        "language": node["language"],
        "file_path": node.get("file_path"),
        "start_line": node.get("start_line"),
        "end_line": node.get("end_line"),
    }
    metadata = node.get("metadata")
    if isinstance(metadata, dict) and metadata:
        cleaned["metadata"] = copy.deepcopy(metadata)
    return cleaned


def _reconcile_duplicate_node(existing: dict[str, Any], incoming: dict[str, Any]) -> dict[str, Any]:
    core_fields = ("name", "kind", "language", "file_path", "start_line", "end_line")
    diffs = [
        f"{field}: '{existing.get(field)}' vs '{incoming.get(field)}'"
        for field in core_fields
        if existing.get(field) != incoming.get(field)
    ]
    if diffs:
        raise GraphConflictError(
            f"Conflicting node definitions for id '{existing['id']}': {', '.join(diffs)}"
        )

    merged = copy.deepcopy(existing)
    incoming_meta = incoming.get("metadata")
    if incoming_meta:
        base_meta = dict(merged.get("metadata") or {})
        for key, val in incoming_meta.items():
            if key in base_meta and base_meta[key] != val:
                raise GraphConflictError(
                    f"Conflicting metadata key '{key}' for id '{existing['id']}': "
                    f"'{base_meta[key]}' vs '{val}'"
                )
            base_meta[key] = val
        merged["metadata"] = base_meta
    return merged


def _normalize_edge(
    edge: dict[str, Any],
    source_project_node_ids: set[str],
    target_project_node_id: str,
) -> dict[str, Any]:
    src = edge["source"]
    tgt = edge["target"]
    if src in source_project_node_ids:
        src = target_project_node_id
    if tgt in source_project_node_ids:
        tgt = target_project_node_id

    normalized: dict[str, Any] = {
        "source": src,
        "target": tgt,
        "kind": edge["kind"],
        "evidence_file": edge.get("evidence_file"),
        "evidence_line": edge.get("evidence_line"),
        "confidence": edge["confidence"],
    }
    if edge.get("derived_from") is not None:
        normalized["derived_from"] = list(edge["derived_from"])
    return normalized


def _deduplicate_edges(edges: list[dict[str, Any]]) -> list[dict[str, Any]]:
    unique: dict[tuple[Any, ...], dict[str, Any]] = {}
    for edge in edges:
        key = (
            edge["source"],
            edge["target"],
            edge["kind"],
            edge.get("evidence_file"),
            edge.get("evidence_line"),
        )
        if key not in unique:
            unique[key] = edge
        elif edge["kind"] == "depends_on":
            # Merge derived_from provenance cleanly if an existing depends_on edge is present
            existing = unique[key]
            combined = _ordered_kinds(
                set(existing.get("derived_from") or []) | set(edge.get("derived_from") or [])
            )
            if combined:
                existing["derived_from"] = combined
    return list(unique.values())


def _derive_depends_on_edges(
    nodes_by_id: dict[str, dict[str, Any]],
    raw_edges: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Derive file-to-file depends_on edges strictly from resolved intra-repo dependency edges.

    Rules:
    - Only 'imports', 'inherits', 'implements', and 'calls' contribute ('contains' is structural only).
    - Edges with 'unresolved_external' confidence do not contribute.
    - Both source and target must resolve to distinct 'file' nodes via file_path (package-level
      wildcard imports with file_path=None are NOT blindly expanded across all files).
    - Intra-file edges (source_file == target_file) do not produce self-loop depends_on edges.
    """
    file_node_ids = {nid for nid, n in nodes_by_id.items() if n["kind"] == "file"}
    grouped: dict[tuple[str, str], list[dict[str, Any]]] = {}

    for edge in raw_edges:
        kind = edge["kind"]
        if kind not in DEPENDENCY_CONTRIBUTING_KINDS:
            continue
        if edge.get("confidence") == "unresolved_external":
            continue

        src_file = _owning_file_id(nodes_by_id.get(edge["source"]), file_node_ids)
        tgt_file = _owning_file_id(nodes_by_id.get(edge["target"]), file_node_ids)
        if src_file is None or tgt_file is None or src_file == tgt_file:
            continue

        grouped.setdefault((src_file, tgt_file), []).append(edge)

    derived: list[dict[str, Any]] = []
    for (src_file, tgt_file), contributing in grouped.items():
        kinds_present = _ordered_kinds({e["kind"] for e in contributing})
        best_evidence = min(
            contributing,
            key=lambda e: (
                DEPENDENCY_EDGE_PRIORITY.index(e["kind"]),
                e.get("evidence_line") if e.get("evidence_line") is not None else 10**9,
            ),
        )
        best_conf = (
            "static"
            if any(e.get("confidence") == "static" for e in contributing)
            else "inferred_local"
        )
        derived.append(
            {
                "source": src_file,
                "target": tgt_file,
                "kind": "depends_on",
                "evidence_file": best_evidence.get("evidence_file") or src_file,
                "evidence_line": best_evidence.get("evidence_line") or 1,
                "confidence": best_conf,
                "derived_from": kinds_present,
            }
        )

    return derived


def _owning_file_id(node: dict[str, Any] | None, file_node_ids: set[str]) -> str | None:
    if node is None or node["kind"] not in FILE_OWNED_NODE_KINDS:
        return None
    fp = node.get("file_path")
    if fp and fp in file_node_ids:
        return fp
    return None


def _ordered_kinds(kinds: set[str]) -> list[str]:
    return [k for k in DEPENDENCY_EDGE_PRIORITY if k in kinds]


def _collect_languages(
    documents: list[dict[str, Any]],
    nodes_by_id: dict[str, dict[str, Any]],
) -> list[str]:
    langs: set[str] = set()
    for node in nodes_by_id.values():
        lang = node.get("language")
        if lang in ("java", "python"):
            langs.add(lang)
    if not langs:
        for doc in documents:
            for lang in doc.get("project_metadata", {}).get("languages", []):
                if lang in ("java", "python"):
                    langs.add(lang)
    return sorted(langs) if langs else ["java"]
