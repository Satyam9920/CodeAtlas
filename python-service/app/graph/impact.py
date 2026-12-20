"""Reverse-dependency change-impact traversal producing a traceable POTENTIAL IMPACT SET."""

from __future__ import annotations

from collections import deque
from typing import Any, Iterable

from .cycles import build_dependency_digraph


def analyze_change_impact(
    graph: dict[str, Any],
    target_node_id: str,
    max_hops: int | None = 3,
    edge_kinds: Iterable[str] = ("depends_on",),
) -> dict[str, Any]:
    """Traverse reverse dependency edges via deterministic BFS from target_node_id.

    Args:
        graph: Unified CodeAtlas v1 graph document.
        target_node_id: Node ID representing the proposed change location.
        max_hops: Maximum hop depth (>= 0), or None for unlimited reverse traversal.
        edge_kinds: Dependency edge kinds to traverse (non-dependency 'contains' is ignored).
    """
    if max_hops is not None and max_hops < 0:
        raise ValueError("max_hops must be >= 0 or None for unlimited depth.")

    nodes_by_id = {node["id"]: node for node in graph.get("nodes", [])}
    if target_node_id not in nodes_by_id:
        raise KeyError(f"Target node '{target_node_id}' not found in graph.")

    digraph = build_dependency_digraph(graph, edge_kinds=edge_kinds)
    reverse_graph = digraph.reverse(copy=False)
    traversed_kinds = sorted(frozenset(edge_kinds) - {"contains"})

    visited: set[str] = {target_node_id}
    # Queue stores (current_node_id, hop_distance, forward_path_to_target)
    queue: deque[tuple[str, int, list[str]]] = deque([(target_node_id, 0, [target_node_id])])
    impacted_entries: list[dict[str, Any]] = []

    while queue:
        current_id, dist, path_to_target = queue.popleft()
        if max_hops is not None and dist >= max_hops:
            continue

        for dependent_id in sorted(reverse_graph.successors(current_id)):
            if dependent_id in visited:
                continue
            visited.add(dependent_id)

            next_dist = dist + 1
            full_path = [dependent_id] + path_to_target
            dep_node = nodes_by_id[dependent_id]
            evidence_steps = _build_evidence_steps(digraph, full_path)

            impacted_entries.append(
                {
                    "node_id": dependent_id,
                    "name": dep_node["name"],
                    "kind": dep_node["kind"],
                    "language": dep_node["language"],
                    "file_path": dep_node.get("file_path"),
                    "hop_distance": next_dist,
                    "impact_tier": "direct" if next_dist == 1 else "indirect",
                    "path": full_path,
                    "evidence_steps": evidence_steps,
                }
            )
            queue.append((dependent_id, next_dist, full_path))

    impacted_entries.sort(key=lambda item: (item["hop_distance"], item["node_id"]))
    direct_count = sum(1 for item in impacted_entries if item["hop_distance"] == 1)
    indirect_count = len(impacted_entries) - direct_count

    target_node = nodes_by_id[target_node_id]
    return {
        "project_id": graph.get("project_id"),
        "label": "POTENTIAL IMPACT SET",
        "disclaimer": (
            "Static reverse-dependency traversal estimate; runtime impact is not guaranteed "
            "and dynamic dispatch, reflection, or unmodeled side effects may be missed."
        ),
        "target_node": {
            "id": target_node["id"],
            "name": target_node["name"],
            "kind": target_node["kind"],
            "language": target_node["language"],
            "file_path": target_node.get("file_path"),
        },
        "max_hops": max_hops,
        "edge_kinds_traversed": traversed_kinds,
        "total_impacted_nodes": len(impacted_entries),
        "direct_impact_count": direct_count,
        "indirect_impact_count": indirect_count,
        "potential_impact_set": impacted_entries,
    }


def _build_evidence_steps(digraph, path: list[str]) -> list[dict[str, Any]]:
    steps: list[dict[str, Any]] = []
    for idx in range(len(path) - 1):
        src = path[idx]
        tgt = path[idx + 1]
        edge_data = digraph[src][tgt]
        first_ev = edge_data["evidence"][0]
        steps.append(
            {
                "from": src,
                "to": tgt,
                "kinds": list(edge_data["kinds"]),
                "evidence_file": first_ev.get("evidence_file"),
                "evidence_line": first_ev.get("evidence_line"),
            }
        )
    return steps
