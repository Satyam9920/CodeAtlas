"""Structural and coupling metrics calculated deterministically with NetworkX."""

from __future__ import annotations

from collections import Counter
from typing import Any, Iterable

from .cycles import DEPENDENCY_EDGE_KINDS, NON_DEPENDENCY_EDGE_KINDS, build_dependency_digraph, detect_cycles


EDGE_KIND_DEFAULT_NODE_KINDS: dict[str, tuple[str, ...]] = {
    "depends_on": ("file",),
    "imports": ("file", "module", "package", "class", "interface", "function"),
    "inherits": ("class", "interface"),
    "implements": ("class", "interface"),
    "calls": ("function", "method"),
}

_DEFAULT_NODE_KINDS: Any = object()


def default_node_kinds_for_edge_kind(edge_kind: str) -> tuple[str, ...]:
    """Return the verified entity node kinds matching a coupling metric edge_kind."""
    if edge_kind in NON_DEPENDENCY_EDGE_KINDS or edge_kind not in DEPENDENCY_EDGE_KINDS:
        raise ValueError(
            f"Unsupported coupling metric edge_kind '{edge_kind}'. "
            f"Allowed: {sorted(DEPENDENCY_EDGE_KINDS)}"
        )
    return EDGE_KIND_DEFAULT_NODE_KINDS[edge_kind]


def compute_metrics(
    graph: dict[str, Any],
    edge_kind: str = "depends_on",
    node_kinds: Iterable[str] | None = _DEFAULT_NODE_KINDS,
) -> dict[str, Any]:
    """Compute coupling metrics, cycle membership, and graph summary counts.

    Metrics are computed on a deduplicated NetworkX DiGraph of `edge_kind`
    (parallel/duplicate edges between the same source and target are counted once).
    Non-dependency edges ('contains') are rejected for coupling metrics.
    """
    resolved_defaults = default_node_kinds_for_edge_kind(edge_kind)

    if node_kinds is _DEFAULT_NODE_KINDS:
        allowed_node_kinds: frozenset[str] | None = frozenset(resolved_defaults)
    elif node_kinds is None:
        allowed_node_kinds = None
    else:
        allowed_node_kinds = frozenset(node_kinds)

    digraph = build_dependency_digraph(
        graph,
        edge_kinds=(edge_kind,),
        node_kinds=allowed_node_kinds,
    )
    cycles = detect_cycles(
        graph,
        edge_kinds=(edge_kind,),
        node_kinds=allowed_node_kinds,
    )

    node_to_scc: dict[str, str] = {}
    for cycle in cycles:
        for member in cycle["members"]:
            node_to_scc[member] = cycle["scc_id"]
    nodes = graph.get("nodes", [])
    edges = graph.get("edges", [])

    node_metrics: list[dict[str, Any]] = []
    node_metrics_by_id: dict[str, dict[str, Any]] = {}

    for node in nodes:
        if allowed_node_kinds is not None and node["kind"] not in allowed_node_kinds:
            continue
        nid = node["id"]
        direct_dependents = sorted(digraph.predecessors(nid))
        direct_dependencies = sorted(digraph.successors(nid))
        in_deg = len(direct_dependents)
        out_deg = len(direct_dependencies)
        scc_id = node_to_scc.get(nid)

        entry = {
            "node_id": nid,
            "name": node["name"],
            "kind": node["kind"],
            "language": node["language"],
            "in_degree": in_deg,
            "out_degree": out_deg,
            "total_degree": in_deg + out_deg,
            "direct_dependencies_count": out_deg,
            "direct_dependents_count": in_deg,
            "direct_dependencies": direct_dependencies,
            "direct_dependents": direct_dependents,
            "in_cycle": scc_id is not None,
            "scc_id": scc_id,
        }
        node_metrics.append(entry)
        node_metrics_by_id[nid] = entry

    node_metrics.sort(key=lambda m: (-m["total_degree"], -m["in_degree"], m["node_id"]))

    nodes_by_language = dict(sorted(Counter(n["language"] for n in nodes).items()))
    nodes_by_kind = dict(sorted(Counter(n["kind"] for n in nodes).items()))
    edges_by_kind = dict(sorted(Counter(e["kind"] for e in edges).items()))
    nodes_in_cycles = sum(len(c["members"]) for c in cycles)

    return {
        "project_id": graph.get("project_id"),
        "analysis_edge_kind": edge_kind,
        "summary": {
            "total_nodes": len(nodes),
            "total_edges": len(edges),
            "nodes_by_language": nodes_by_language,
            "nodes_by_kind": nodes_by_kind,
            "edges_by_kind": edges_by_kind,
            "cycle_count": len(cycles),
            "nodes_in_cycles": nodes_in_cycles,
        },
        "cycles": cycles,
        "node_metrics": node_metrics,
        "node_metrics_by_id": node_metrics_by_id,
        "caveat": "Metrics indicate structural review candidates, not proof of poor design.",
    }
