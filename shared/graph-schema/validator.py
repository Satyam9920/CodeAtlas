"""Reusable JSON Schema and semantic integrity validator for CodeAtlas graph v1 payloads."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

SCHEMA_PATH = Path(__file__).resolve().parent / "graph.v1.schema.json"
SOURCE_BOUND_NODE_KINDS = {"module", "file", "class", "interface", "function", "method"}
EVIDENCE_REQUIRED_EDGE_KINDS = {"imports", "inherits", "implements", "calls"}


def load_schema(schema_path: Path = SCHEMA_PATH) -> dict[str, Any]:
    """Load and validate the Draft 2020-12 JSON Schema definition."""
    with schema_path.open("r", encoding="utf-8") as handle:
        schema = json.load(handle)
    Draft202012Validator.check_schema(schema)
    return schema


def validate_graph_document(
    document: dict[str, Any],
    schema: dict[str, Any] | None = None,
) -> list[str]:
    """Validate a graph payload for both JSON Schema compliance and semantic integrity.

    Returns a list of human-readable error strings; an empty list means valid.
    """
    active_schema = schema if schema is not None else load_schema()
    validator = Draft202012Validator(active_schema)

    errors: list[str] = []
    for err in sorted(validator.iter_errors(document), key=lambda e: list(e.path)):
        path_str = ".".join(str(part) for part in err.path) or "<root>"
        errors.append(f"Schema error at {path_str}: {err.message}")

    if errors:
        return errors

    node_ids: set[str] = set()
    for idx, node in enumerate(document["nodes"]):
        node_id = node["id"]
        if node_id in node_ids:
            errors.append(f"Semantic error at nodes[{idx}]: duplicate node id '{node_id}'")
        node_ids.add(node_id)

        start_line = node.get("start_line")
        end_line = node.get("end_line")
        if start_line is not None and end_line is not None and end_line < start_line:
            errors.append(
                f"Semantic error at nodes[{idx}] ({node_id}): end_line ({end_line}) < start_line ({start_line})"
            )

        if node["kind"] in SOURCE_BOUND_NODE_KINDS:
            if not node.get("file_path") or start_line is None or end_line is None:
                errors.append(
                    f"Semantic error at nodes[{idx}] ({node_id}): kind '{node['kind']}' requires file_path, start_line, and end_line"
                )

    for idx, edge in enumerate(document["edges"]):
        source = edge["source"]
        target = edge["target"]
        if source not in node_ids:
            errors.append(
                f"Semantic error at edges[{idx}]: source '{source}' does not exist in nodes"
            )
        if target not in node_ids:
            errors.append(
                f"Semantic error at edges[{idx}]: target '{target}' does not exist in nodes"
            )
        if edge["kind"] in EVIDENCE_REQUIRED_EDGE_KINDS:
            if not edge.get("evidence_file") or edge.get("evidence_line") is None:
                errors.append(
                    f"Semantic error at edges[{idx}]: edge kind '{edge['kind']}' requires evidence_file and evidence_line"
                )

    return errors
