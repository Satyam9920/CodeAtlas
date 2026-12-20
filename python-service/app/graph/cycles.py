"""NetworkX Strongly Connected Components (SCC) circular dependency detection."""

from __future__ import annotations

from collections import deque
from typing import Any, Iterable

import networkx as nx

DEPENDENCY_EDGE_KINDS = frozenset({"depends_on", "imports", "inherits", "implements", "calls"})
NON_DEPENDENCY_EDGE_KINDS = frozenset({"contains"})


def build_dependency_digraph(
    graph: dict[str, Any],
    edge_kinds: Iterable[str] = ("depends_on",),
    node_kinds: Iterable[str] | None = None,
) -> nx.DiGraph:
    """Build a deduplicated NetworkX DiGraph over dependency edges only (ignores 'contains')."""
    selected_kinds = frozenset(edge_kinds) - NON_DEPENDENCY_EDGE_KINDS
    unknown = selected_kinds - DEPENDENCY_EDGE_KINDS
    if unknown:
        raise ValueError(f"Unsupported dependency edge kind(s): {sorted(unknown)}")

    allowed_node_kinds = frozenset(node_kinds) if node_kinds is not None else None
    digraph = nx.DiGraph()
    included_nodes = [
        node
        for node in graph.get("nodes", [])
        if allowed_node_kinds is None or node["kind"] in allowed_node_kinds
    ]
    node_ids = {node["id"] for node in included_nodes}
    for node in included_nodes:
        digraph.add_node(
            node["id"],
            name=node["name"],
            kind=node["kind"],
            language=node["language"],
            file_path=node.get("file_path"),
        )

    for edge in graph.get("edges", []):
        if edge["kind"] not in selected_kinds:
            continue
        src = edge["source"]
        tgt = edge["target"]
        if src not in node_ids or tgt not in node_ids:
            continue
        if not digraph.has_edge(src, tgt):
            digraph.add_edge(src, tgt, kinds=[edge["kind"]], evidence=[edge])
        else:
            edge_data = digraph[src][tgt]
            if edge["kind"] not in edge_data["kinds"]:
                edge_data["kinds"].append(edge["kind"])
            edge_data["evidence"].append(edge)

    return digraph


def detect_cycles(
    graph: dict[str, Any],
    edge_kinds: Iterable[str] = ("depends_on",),
    node_kinds: Iterable[str] | None = None,
) -> list[dict[str, Any]]:
    """Detect circular dependencies via Tarjan SCC on the selected dependency projection.

    - Multi-node SCCs (|V| > 1) and self-loops (u -> u) are reported as cycles.
    - Isolated nodes and ordinary acyclic dependency chains are excluded.
    - Non-dependency edges (e.g., 'contains') are always ignored.
    """
    selected_list = sorted(frozenset(edge_kinds) - NON_DEPENDENCY_EDGE_KINDS)
    digraph = build_dependency_digraph(graph, edge_kinds=selected_list, node_kinds=node_kinds)

    raw_cycles: list[tuple[list[str], bool]] = []
    for scc in nx.strongly_connected_components(digraph):
        members = sorted(scc)
        if len(members) > 1:
            raw_cycles.append((members, False))
        elif len(members) == 1:
            only = members[0]
            if digraph.has_edge(only, only):
                raw_cycles.append((members, True))

    raw_cycles.sort(key=lambda item: (item[0], item[1]))

    results: list[dict[str, Any]] = []
    edge_kind_label = selected_list[0] if len(selected_list) == 1 else ",".join(selected_list)
    for idx, (members, is_self_loop) in enumerate(raw_cycles, start=1):
        cycle_path = _extract_deterministic_cycle_path(digraph, members, is_self_loop)
        results.append(
            {
                "scc_id": f"scc_{idx}",
                "edge_kind": edge_kind_label,
                "members": members,
                "cycle_path": cycle_path,
                "is_self_loop": is_self_loop,
            }
        )
    return results


def _extract_deterministic_cycle_path(
    digraph: nx.DiGraph,
    members: list[str],
    is_self_loop: bool,
) -> list[str]:
    start = members[0]
    if is_self_loop:
        return [start, start]

    member_set = set(members)
    queue: deque[list[str]] = deque()
    visited: set[str] = set()

    for neighbor in sorted(digraph.successors(start)):
        if neighbor not in member_set:
            continue
        if neighbor == start:
            return [start, start]
        visited.add(neighbor)
        queue.append([start, neighbor])

    while queue:
        path = queue.popleft()
        tail = path[-1]
        for neighbor in sorted(digraph.successors(tail)):
            if neighbor not in member_set:
                continue
            if neighbor == start:
                return path + [start]
            if neighbor not in visited:
                visited.add(neighbor)
                queue.append(path + [neighbor])

    return members + [start]
