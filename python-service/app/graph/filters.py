"""Pure, non-mutating graph filtering utilities for language, kind, file, and neighborhood views."""

from __future__ import annotations

import copy
from collections import deque
from typing import Any, Iterable

import networkx as nx


def filter_graph(
    graph: dict[str, Any],
    *,
    languages: Iterable[str] | None = None,
    node_kinds: Iterable[str] | None = None,
    edge_kinds: Iterable[str] | None = None,
    file_path: str | None = None,
    search: str | None = None,
    focus_node_id: str | None = None,
    depth: int | None = None,
) -> dict[str, Any]:
    """Return a derived graph view without mutating the source graph document."""
    if depth is not None and depth < 0:
        raise ValueError("depth must be >= 0 or None.")

    all_nodes = graph.get("nodes", [])
    all_edges = graph.get("edges", [])
    nodes_by_id = {n["id"]: n for n in all_nodes}

    if focus_node_id is not None and focus_node_id not in nodes_by_id:
        raise KeyError(f"Focus node '{focus_node_id}' not found in graph.")

    lang_set = frozenset(languages) if languages is not None else None
    node_kind_set = frozenset(node_kinds) if node_kinds is not None else None
    edge_kind_set = frozenset(edge_kinds) if edge_kinds is not None else None
    search_norm = search.strip().lower() if search and search.strip() else None

    candidate_ids: set[str] = set()
    for node in all_nodes:
        if lang_set is not None and node["language"] not in lang_set:
            continue
        if node_kind_set is not None and node["kind"] not in node_kind_set:
            continue
        if file_path is not None and not _matches_file_path(node.get("file_path"), file_path):
            continue
        if search_norm is not None:
            haystack = f"{node['name']} {node.get('file_path') or ''} {node['id']}".lower()
            if search_norm not in haystack:
                continue
        candidate_ids.add(node["id"])

    if focus_node_id is not None:
        if focus_node_id not in candidate_ids:
            candidate_ids = set()
        else:
            neighborhood = _extract_neighborhood(
                candidate_ids=candidate_ids,
                edges=all_edges,
                edge_kind_set=edge_kind_set,
                focus_node_id=focus_node_id,
                depth=depth,
            )
            candidate_ids = neighborhood

    filtered_nodes = [copy.deepcopy(n) for n in all_nodes if n["id"] in candidate_ids]
    filtered_edges = [
        copy.deepcopy(e)
        for e in all_edges
        if e["source"] in candidate_ids
        and e["target"] in candidate_ids
        and (edge_kind_set is None or e["kind"] in edge_kind_set)
    ]

    orig_meta = graph.get("project_metadata", {})
    present_langs = sorted({n["language"] for n in filtered_nodes if n["language"] in ("java", "python")})
    if not present_langs:
        present_langs = list(orig_meta.get("languages", ["java"]))

    return {
        "schema_version": graph["schema_version"],
        "project_id": graph["project_id"],
        "project_metadata": {
            "name": orig_meta.get("name", graph["project_id"]),
            "languages": present_langs,
            "source_type": orig_meta.get("source_type", "fixture"),
            "file_count": sum(1 for n in filtered_nodes if n["kind"] == "file"),
            "notes": "Filtered derived view (original graph preserved unmodified).",
        },
        "nodes": filtered_nodes,
        "edges": filtered_edges,
    }


def _matches_file_path(node_file_path: str | None, query: str) -> bool:
    if node_file_path is None:
        return False
    norm_query = query.replace("\\", "/").strip()
    if norm_query.endswith("/"):
        return node_file_path.startswith(norm_query)
    return node_file_path == norm_query or node_file_path.startswith(norm_query + "/")


def _extract_neighborhood(
    candidate_ids: set[str],
    edges: list[dict[str, Any]],
    edge_kind_set: frozenset[str] | None,
    focus_node_id: str,
    depth: int | None,
) -> set[str]:
    undirected = nx.Graph()
    for nid in candidate_ids:
        undirected.add_node(nid)

    for edge in edges:
        if edge["source"] in candidate_ids and edge["target"] in candidate_ids:
            if edge_kind_set is None or edge["kind"] in edge_kind_set:
                undirected.add_edge(edge["source"], edge["target"])

    visited: set[str] = {focus_node_id}
    queue: deque[tuple[str, int]] = deque([(focus_node_id, 0)])

    while queue:
        current, dist = queue.popleft()
        if depth is not None and dist >= depth:
            continue
        for neighbor in sorted(undirected.neighbors(current)):
            if neighbor not in visited:
                visited.add(neighbor)
                queue.append((neighbor, dist + 1))

    return visited
