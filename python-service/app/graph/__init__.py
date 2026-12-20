"""Cross-language graph normalization, NetworkX analysis, change-impact, and filtering."""

from .cycles import DEPENDENCY_EDGE_KINDS, build_dependency_digraph, detect_cycles
from .filters import filter_graph
from .impact import analyze_change_impact
from .metrics import (
    EDGE_KIND_DEFAULT_NODE_KINDS,
    compute_metrics,
    default_node_kinds_for_edge_kind,
)
from .normalizer import GraphConflictError, GraphValidationError, normalize_and_merge

__all__ = [
    "DEPENDENCY_EDGE_KINDS",
    "EDGE_KIND_DEFAULT_NODE_KINDS",
    "GraphConflictError",
    "GraphValidationError",
    "analyze_change_impact",
    "build_dependency_digraph",
    "compute_metrics",
    "default_node_kinds_for_edge_kind",
    "detect_cycles",
    "filter_graph",
    "normalize_and_merge",
]
