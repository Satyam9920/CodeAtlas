"""Comprehensive pytest suite for CodeAtlas Phase 3 Graph Engine (normalizer, cycles, metrics, impact, filters)."""

from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

import pytest

PYTHON_SERVICE_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = PYTHON_SERVICE_ROOT.parent
SCHEMA_DIR = REPO_ROOT / "shared" / "graph-schema"
FIXTURES_DIR = SCHEMA_DIR / "fixtures"
SAMPLE_REPOS_DIR = REPO_ROOT / "sample-repositories"
JAVA_ACTUAL_ARTIFACT = (
    REPO_ROOT / "java-backend" / "target" / "test-artifacts" / "java-sample-mini.actual-graph.json"
)

if str(PYTHON_SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(PYTHON_SERVICE_ROOT))
if str(SCHEMA_DIR) not in sys.path:
    sys.path.insert(0, str(SCHEMA_DIR))

from app.graph import (  # noqa: E402
    EDGE_KIND_DEFAULT_NODE_KINDS,
    GraphConflictError,
    GraphValidationError,
    analyze_change_impact,
    compute_metrics,
    default_node_kinds_for_edge_kind,
    detect_cycles,
    filter_graph,
    normalize_and_merge,
)
from app.parsers import PythonSourceParser  # noqa: E402
from validator import validate_graph_document  # noqa: E402


def _load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def _edge_sig(edge: dict) -> tuple:
    return (
        edge["source"],
        edge["target"],
        edge["kind"],
        edge.get("evidence_file"),
        edge.get("evidence_line"),
        tuple(edge.get("derived_from") or []),
    )


def _node_sig(node: dict) -> tuple:
    return (
        node["id"],
        node["name"],
        node["kind"],
        node["language"],
        node["file_path"],
        node["start_line"],
        node["end_line"],
    )


def _build_normalized_java_mini() -> dict:
    java_actual = _load_json(JAVA_ACTUAL_ARTIFACT)
    return normalize_and_merge([java_actual], project_id="java-sample-mini", project_name="Java Sample Mini")


def _build_normalized_python_mini() -> dict:
    py_actual = PythonSourceParser().parse_directory(
        SAMPLE_REPOS_DIR / "python-sample-mini",
        "python-sample-mini",
        "Python Sample Mini",
    ).graph
    return normalize_and_merge([py_actual], project_id="python-sample-mini", project_name="Python Sample Mini")


def _build_normalized_mixed_mini() -> dict:
    expected = _load_json(FIXTURES_DIR / "mixed-polyglot-mini.expected-graph.json")
    java_nodes = [
        copy.deepcopy(n)
        for n in expected["nodes"]
        if n["language"] in ("java", "system")
    ]
    java_node_ids = {n["id"] for n in java_nodes}
    java_raw_edges = [
        copy.deepcopy(e)
        for e in expected["edges"]
        if e["kind"] != "depends_on" and e["source"] in java_node_ids and e["target"] in java_node_ids
    ]
    java_doc = {
        "schema_version": "1.0.0",
        "project_id": "mixed-polyglot-mini-java",
        "project_metadata": {"name": "Mixed Java Part", "languages": ["java"], "source_type": "fixture"},
        "nodes": java_nodes,
        "edges": java_raw_edges,
    }
    py_doc = PythonSourceParser().parse_directory(
        SAMPLE_REPOS_DIR / "mixed-polyglot-mini",
        "mixed-polyglot-mini-py",
        "Mixed Python Part",
    ).graph

    return normalize_and_merge(
        [java_doc, py_doc],
        project_id="mixed-polyglot-mini",
        project_name="Mixed Polyglot Mini",
    )


# ==============================================================================
# PART B & H — GRAPH NORMALIZATION & FIXTURE PARITY
# ==============================================================================


def test_java_only_normalization_matches_expected_graph_fixture() -> None:
    normalized = _build_normalized_java_mini()
    expected = _load_json(FIXTURES_DIR / "java-sample-mini.expected-graph.json")

    assert validate_graph_document(normalized) == []
    assert {_node_sig(n) for n in normalized["nodes"]} == {_node_sig(n) for n in expected["nodes"]}
    assert {_edge_sig(e) for e in normalized["edges"]} == {_edge_sig(e) for e in expected["edges"]}


def test_python_only_normalization_matches_expected_graph_fixture() -> None:
    normalized = _build_normalized_python_mini()
    expected = _load_json(FIXTURES_DIR / "python-sample-mini.expected-graph.json")

    assert validate_graph_document(normalized) == []
    assert {_node_sig(n) for n in normalized["nodes"]} == {_node_sig(n) for n in expected["nodes"]}
    assert {_edge_sig(e) for e in normalized["edges"]} == {_edge_sig(e) for e in expected["edges"]}


def test_mixed_language_merging_preserves_identities_and_matches_expected_graph() -> None:
    normalized = _build_normalized_mixed_mini()
    expected = _load_json(FIXTURES_DIR / "mixed-polyglot-mini.expected-graph.json")

    assert validate_graph_document(normalized) == []
    assert normalized["project_metadata"]["languages"] == ["java", "python"]
    assert {_node_sig(n) for n in normalized["nodes"]} == {_node_sig(n) for n in expected["nodes"]}
    assert {_edge_sig(e) for e in normalized["edges"]} == {_edge_sig(e) for e in expected["edges"]}

    # Verify no cross-language calls were fabricated
    nodes_by_id = {n["id"]: n for n in normalized["nodes"]}
    for edge in normalized["edges"]:
        if edge["kind"] == "calls":
            assert nodes_by_id[edge["source"]]["language"] == nodes_by_id[edge["target"]]["language"]


def test_normalizer_handles_duplicate_nodes_duplicate_edges_and_wildcard_package_imports() -> None:
    doc_a = {
        "schema_version": "1.0.0",
        "project_id": "dup-test",
        "project_metadata": {"name": "Dup Test", "languages": ["java"]},
        "nodes": [
            {"id": "project::dup-test", "name": "dup-test", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "java::pkg::com.a", "name": "com.a", "kind": "package", "language": "java", "file_path": None, "start_line": None, "end_line": None},
            {"id": "A.java", "name": "A.java", "kind": "file", "language": "java", "file_path": "A.java", "start_line": 1, "end_line": 5},
            {"id": "B.java", "name": "B.java", "kind": "file", "language": "java", "file_path": "B.java", "start_line": 1, "end_line": 5},
        ],
        "edges": [
            # Wildcard import targeting a package node (file_path=None) must NOT invent depends_on edges
            {"source": "B.java", "target": "java::pkg::com.a", "kind": "imports", "evidence_file": "B.java", "evidence_line": 2, "confidence": "static"},
            {"source": "B.java", "target": "A.java", "kind": "imports", "evidence_file": "B.java", "evidence_line": 3, "confidence": "static"},
        ],
    }
    doc_b = copy.deepcopy(doc_a)

    merged = normalize_and_merge([doc_a, doc_b], project_id="dup-test")
    assert len(merged["nodes"]) == 4
    depends_edges = [e for e in merged["edges"] if e["kind"] == "depends_on"]
    assert len(depends_edges) == 1
    assert depends_edges[0]["source"] == "B.java"
    assert depends_edges[0]["target"] == "A.java"


def test_normalizer_rejects_conflicting_node_definitions_and_invalid_documents() -> None:
    base = {
        "schema_version": "1.0.0",
        "project_id": "conflict-a",
        "project_metadata": {"name": "Conflict", "languages": ["python"]},
        "nodes": [
            {"id": "project::conflict-a", "name": "conflict-a", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "mod.py", "name": "mod.py", "kind": "file", "language": "python", "file_path": "mod.py", "start_line": 1, "end_line": 10},
        ],
        "edges": [],
    }
    conflicting = copy.deepcopy(base)
    conflicting["nodes"][1]["end_line"] = 99

    with pytest.raises(GraphConflictError):
        normalize_and_merge([base, conflicting], project_id="conflict")

    invalid_doc = {"schema_version": "1.0.0", "project_id": "bad"}
    with pytest.raises(GraphValidationError):
        normalize_and_merge([invalid_doc])


# ==============================================================================
# PART C & H — CIRCULAR DEPENDENCIES (SCC)
# ==============================================================================


@pytest.mark.parametrize(
    ("builder", "fixture_name"),
    [
        (_build_normalized_java_mini, "java-sample-mini.expected-analysis.json"),
        (_build_normalized_python_mini, "python-sample-mini.expected-analysis.json"),
        (_build_normalized_mixed_mini, "mixed-polyglot-mini.expected-analysis.json"),
    ],
)
def test_scc_cycle_detection_matches_expected_analysis_fixtures(builder, fixture_name: str) -> None:
    graph = builder()
    expected = _load_json(FIXTURES_DIR / fixture_name)

    cycles = detect_cycles(graph, edge_kinds=("depends_on",))
    actual_members = [sorted(c["members"]) for c in cycles]
    expected_members = sorted([sorted(c["members"]) for c in expected["expected_cycles"]])
    assert actual_members == expected_members

    for cycle in cycles:
        path = cycle["cycle_path"]
        assert path[0] == path[-1]
        assert set(path).issubset(set(cycle["members"]))
        assert len(path) >= 2


def test_scc_handles_multiple_independent_cycles_self_loops_and_acyclic_chains() -> None:
    graph = {
        "schema_version": "1.0.0",
        "project_id": "synthetic-scc",
        "project_metadata": {"name": "Synthetic", "languages": ["python"]},
        "nodes": [
            {"id": "project::synthetic-scc", "name": "synthetic-scc", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "a.py", "name": "a.py", "kind": "file", "language": "python", "file_path": "a.py", "start_line": 1, "end_line": 5},
            {"id": "b.py", "name": "b.py", "kind": "file", "language": "python", "file_path": "b.py", "start_line": 1, "end_line": 5},
            {"id": "c.py", "name": "c.py", "kind": "file", "language": "python", "file_path": "c.py", "start_line": 1, "end_line": 5},
            {"id": "d.py", "name": "d.py", "kind": "file", "language": "python", "file_path": "d.py", "start_line": 1, "end_line": 5},
            {"id": "self.py", "name": "self.py", "kind": "file", "language": "python", "file_path": "self.py", "start_line": 1, "end_line": 5},
            {"id": "isolated.py", "name": "isolated.py", "kind": "file", "language": "python", "file_path": "isolated.py", "start_line": 1, "end_line": 5},
        ],
        "edges": [
            # Cycle 1: a <-> b
            {"source": "a.py", "target": "b.py", "kind": "depends_on", "evidence_file": "a.py", "evidence_line": 1, "confidence": "static"},
            {"source": "b.py", "target": "a.py", "kind": "depends_on", "evidence_file": "b.py", "evidence_line": 1, "confidence": "static"},
            # Self-loop: self -> self
            {"source": "self.py", "target": "self.py", "kind": "depends_on", "evidence_file": "self.py", "evidence_line": 1, "confidence": "static"},
            # Acyclic chain: c -> d (must NOT be flagged)
            {"source": "c.py", "target": "d.py", "kind": "depends_on", "evidence_file": "c.py", "evidence_line": 1, "confidence": "static"},
            # Non-dependency 'contains' forming pseudo-cycle must be ignored
            {"source": "d.py", "target": "c.py", "kind": "contains", "evidence_file": "d.py", "evidence_line": 1, "confidence": "static"},
        ],
    }

    cycles = detect_cycles(graph, edge_kinds=("depends_on", "contains"))
    assert len(cycles) == 2
    assert cycles[0]["members"] == ["a.py", "b.py"]
    assert cycles[0]["is_self_loop"] is False
    assert cycles[1]["members"] == ["self.py"]
    assert cycles[1]["is_self_loop"] is True
    assert cycles[1]["cycle_path"] == ["self.py", "self.py"]


# ==============================================================================
# PART D & H — COUPLING METRICS
# ==============================================================================


@pytest.mark.parametrize(
    ("builder", "fixture_name"),
    [
        (_build_normalized_java_mini, "java-sample-mini.expected-analysis.json"),
        (_build_normalized_python_mini, "python-sample-mini.expected-analysis.json"),
        (_build_normalized_mixed_mini, "mixed-polyglot-mini.expected-analysis.json"),
    ],
)
def test_coupling_metrics_match_expected_analysis_fixtures(builder, fixture_name: str) -> None:
    graph = builder()
    expected = _load_json(FIXTURES_DIR / fixture_name)

    metrics = compute_metrics(graph, edge_kind="depends_on", node_kinds=("file",))
    by_id = metrics["node_metrics_by_id"]

    for file_id, exp_vals in expected["expected_file_metrics"].items():
        actual_vals = by_id[file_id]
        assert actual_vals["in_degree"] == exp_vals["in_degree"]
        assert actual_vals["out_degree"] == exp_vals["out_degree"]
        assert actual_vals["total_degree"] == exp_vals["in_degree"] + exp_vals["out_degree"]
        assert actual_vals["in_cycle"] == exp_vals["in_cycle"]
        assert actual_vals["direct_dependents_count"] == exp_vals["in_degree"]
        assert actual_vals["direct_dependencies_count"] == exp_vals["out_degree"]


def test_coupling_metrics_do_not_double_count_duplicate_edges() -> None:
    graph = {
        "schema_version": "1.0.0",
        "project_id": "dup-metrics",
        "project_metadata": {"name": "Dup Metrics", "languages": ["python"]},
        "nodes": [
            {"id": "project::dup-metrics", "name": "dup-metrics", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "a.py", "name": "a.py", "kind": "file", "language": "python", "file_path": "a.py", "start_line": 1, "end_line": 5},
            {"id": "b.py", "name": "b.py", "kind": "file", "language": "python", "file_path": "b.py", "start_line": 1, "end_line": 5},
        ],
        "edges": [
            {"source": "a.py", "target": "b.py", "kind": "imports", "evidence_file": "a.py", "evidence_line": 1, "confidence": "static"},
            {"source": "a.py", "target": "b.py", "kind": "imports", "evidence_file": "a.py", "evidence_line": 2, "confidence": "static"},
        ],
    }
    metrics = compute_metrics(graph, edge_kind="imports", node_kinds=("file",))
    assert metrics["node_metrics_by_id"]["a.py"]["out_degree"] == 1
    assert metrics["node_metrics_by_id"]["b.py"]["in_degree"] == 1


def test_compute_metrics_default_node_kinds_across_all_dependency_edge_kinds() -> None:
    assert EDGE_KIND_DEFAULT_NODE_KINDS["depends_on"] == ("file",)
    assert default_node_kinds_for_edge_kind("calls") == ("function", "method")
    assert default_node_kinds_for_edge_kind("inherits") == ("class", "interface")
    assert default_node_kinds_for_edge_kind("implements") == ("class", "interface")
    assert default_node_kinds_for_edge_kind("imports") == (
        "file",
        "module",
        "package",
        "class",
        "interface",
        "function",
    )

    java_graph = _build_normalized_java_mini()

    imports_metrics = compute_metrics(java_graph, edge_kind="imports")
    assert imports_metrics["node_metrics_by_id"][
        "src/main/java/com/example/service/OrderService.java"
    ]["out_degree"] == 2
    assert imports_metrics["node_metrics_by_id"][
        "src/main/java/com/example/service/OrderService.java::OrderService"
    ]["in_degree"] == 2

    inherits_metrics = compute_metrics(java_graph, edge_kind="inherits")
    assert inherits_metrics["node_metrics_by_id"][
        "src/main/java/com/example/service/OrderService.java::OrderService"
    ]["out_degree"] == 1
    assert inherits_metrics["node_metrics_by_id"][
        "src/main/java/com/example/core/BaseEntity.java::BaseEntity"
    ]["in_degree"] == 1

    implements_metrics = compute_metrics(java_graph, edge_kind="implements")
    assert implements_metrics["node_metrics_by_id"][
        "src/main/java/com/example/core/BaseEntity.java::BaseEntity"
    ]["out_degree"] == 1
    assert implements_metrics["node_metrics_by_id"][
        "src/main/java/com/example/core/Identifiable.java::Identifiable"
    ]["in_degree"] == 1

    calls_metrics = compute_metrics(java_graph, edge_kind="calls")
    assert calls_metrics["node_metrics_by_id"][
        "src/main/java/com/example/service/OrderService.java::OrderService.createOrder(2)"
    ]["in_degree"] == 1
    assert calls_metrics["node_metrics_by_id"][
        "src/main/java/com/example/service/OrderService.java::OrderService.createOrder(2)"
    ]["out_degree"] == 1

    # Edge kind with zero matching edges returns zero degrees and empty cycles cleanly
    py_graph = _build_normalized_python_mini()
    py_implements = compute_metrics(py_graph, edge_kind="implements")
    assert py_implements["summary"]["cycle_count"] == 0
    assert all(m["total_degree"] == 0 for m in py_implements["node_metrics"])

    # Synthetic calls SCC cycle across function nodes is reflected directly in node_metrics
    call_cycle_graph = {
        "schema_version": "1.0.0",
        "project_id": "call-cycle",
        "project_metadata": {"name": "Call Cycle", "languages": ["python"]},
        "nodes": [
            {"id": "project::call-cycle", "name": "call-cycle", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "a.py", "name": "a.py", "kind": "file", "language": "python", "file_path": "a.py", "start_line": 1, "end_line": 6},
            {"id": "a.py::fn_a", "name": "fn_a", "kind": "function", "language": "python", "file_path": "a.py", "start_line": 1, "end_line": 3},
            {"id": "a.py::fn_b", "name": "fn_b", "kind": "function", "language": "python", "file_path": "a.py", "start_line": 4, "end_line": 6},
        ],
        "edges": [
            {"source": "a.py::fn_a", "target": "a.py::fn_b", "kind": "calls", "evidence_file": "a.py", "evidence_line": 2, "confidence": "static"},
            {"source": "a.py::fn_b", "target": "a.py::fn_a", "kind": "calls", "evidence_file": "a.py", "evidence_line": 5, "confidence": "static"},
        ],
    }
    cyc_calls = compute_metrics(call_cycle_graph, edge_kind="calls")
    assert cyc_calls["summary"]["cycle_count"] == 1
    assert cyc_calls["summary"]["nodes_in_cycles"] == 2
    assert cyc_calls["node_metrics_by_id"]["a.py::fn_a"]["in_cycle"] is True
    assert cyc_calls["node_metrics_by_id"]["a.py::fn_b"]["in_cycle"] is True
    assert cyc_calls["node_metrics_by_id"]["a.py::fn_a"]["in_degree"] == 1
    assert cyc_calls["node_metrics_by_id"]["a.py::fn_a"]["out_degree"] == 1

    # Explicit node_kinds=None includes all node kinds without filtering
    unfiltered = compute_metrics(call_cycle_graph, edge_kind="calls", node_kinds=None)
    assert len(unfiltered["node_metrics"]) == 4


def test_compute_metrics_includes_modules_for_imports_and_handles_empty_graphs() -> None:
    empty_graph = {
        "schema_version": "1.0.0",
        "project_id": "empty-graph",
        "project_metadata": {"name": "Empty", "languages": ["python"]},
        "nodes": [],
        "edges": [],
    }
    for kind in ("depends_on", "imports", "inherits", "implements", "calls"):
        res = compute_metrics(empty_graph, edge_kind=kind)
        assert res["analysis_edge_kind"] == kind
        assert res["summary"]["total_nodes"] == 0
        assert res["summary"]["total_edges"] == 0
        assert res["summary"]["cycle_count"] == 0
        assert res["summary"]["nodes_in_cycles"] == 0
        assert res["cycles"] == []
        assert res["node_metrics"] == []

    module_import_graph = {
        "schema_version": "1.0.0",
        "project_id": "mod-imports",
        "project_metadata": {"name": "Mod Imports", "languages": ["python"]},
        "nodes": [
            {"id": "project::mod-imports", "name": "mod-imports", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "a.py", "name": "a.py", "kind": "file", "language": "python", "file_path": "a.py", "start_line": 1, "end_line": 3},
            {"id": "b.py", "name": "b.py", "kind": "file", "language": "python", "file_path": "b.py", "start_line": 1, "end_line": 3},
            {"id": "python::mod::b", "name": "b", "kind": "module", "language": "python", "file_path": "b.py", "start_line": 1, "end_line": 3},
        ],
        "edges": [
            {"source": "a.py", "target": "python::mod::b", "kind": "imports", "evidence_file": "a.py", "evidence_line": 1, "confidence": "static"},
        ],
    }
    imports_res = compute_metrics(module_import_graph, edge_kind="imports")
    assert imports_res["node_metrics_by_id"]["a.py"]["out_degree"] == 1
    assert imports_res["node_metrics_by_id"]["python::mod::b"]["kind"] == "module"
    assert imports_res["node_metrics_by_id"]["python::mod::b"]["in_degree"] == 1


def test_compute_metrics_calculates_cycles_for_intended_edge_kind_and_node_types() -> None:
    graph = {
        "schema_version": "1.0.0",
        "project_id": "inherits-cycle",
        "project_metadata": {"name": "Inherits Cycle", "languages": ["java"]},
        "nodes": [
            {"id": "project::inherits-cycle", "name": "inherits-cycle", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "A.java", "name": "A.java", "kind": "file", "language": "java", "file_path": "A.java", "start_line": 1, "end_line": 5},
            {"id": "A.java::ClassA", "name": "ClassA", "kind": "class", "language": "java", "file_path": "A.java", "start_line": 1, "end_line": 5},
            {"id": "B.java::ClassB", "name": "ClassB", "kind": "class", "language": "java", "file_path": "B.java", "start_line": 1, "end_line": 5},
            {"id": "I.java::Contract", "name": "Contract", "kind": "interface", "language": "java", "file_path": "I.java", "start_line": 1, "end_line": 3},
        ],
        "edges": [
            {"source": "A.java::ClassA", "target": "B.java::ClassB", "kind": "inherits", "evidence_file": "A.java", "evidence_line": 1, "confidence": "static"},
            {"source": "B.java::ClassB", "target": "A.java::ClassA", "kind": "inherits", "evidence_file": "B.java", "evidence_line": 1, "confidence": "static"},
        ],
    }

    inh_metrics = compute_metrics(graph, edge_kind="inherits")
    assert inh_metrics["summary"]["cycle_count"] == 1
    assert inh_metrics["summary"]["nodes_in_cycles"] == 2
    assert inh_metrics["node_metrics_by_id"]["A.java::ClassA"]["in_cycle"] is True
    assert inh_metrics["node_metrics_by_id"]["I.java::Contract"]["in_cycle"] is False

    # Filtering to interface nodes only excludes class-only cycles and metrics consistently
    iface_only = compute_metrics(graph, edge_kind="inherits", node_kinds=("interface",))
    assert iface_only["summary"]["cycle_count"] == 0
    assert iface_only["cycles"] == []
    assert [m["node_id"] for m in iface_only["node_metrics"]] == ["I.java::Contract"]

    # Unrelated dependency projections do not inherit class inheritance cycles
    assert compute_metrics(graph, edge_kind="depends_on")["summary"]["cycle_count"] == 0
    assert compute_metrics(graph, edge_kind="calls")["summary"]["cycle_count"] == 0


# ==============================================================================
# PART E & H — CHANGE-IMPACT ANALYSIS
# ==============================================================================


@pytest.mark.parametrize(
    ("builder", "fixture_name"),
    [
        (_build_normalized_java_mini, "java-sample-mini.expected-analysis.json"),
        (_build_normalized_python_mini, "python-sample-mini.expected-analysis.json"),
        (_build_normalized_mixed_mini, "mixed-polyglot-mini.expected-analysis.json"),
    ],
)
def test_change_impact_matches_expected_analysis_fixtures(builder, fixture_name: str) -> None:
    graph = builder()
    expected = _load_json(FIXTURES_DIR / fixture_name)

    for case in expected["expected_change_impact_sets"]:
        impact = analyze_change_impact(
            graph,
            target_node_id=case["target_node_id"],
            max_hops=case["max_hops"],
            edge_kinds=(case["edge_kind"],),
        )
        assert impact["label"] == "POTENTIAL IMPACT SET"
        assert "not guaranteed" in impact["disclaimer"].lower()

        actual_set = [
            {"node_id": item["node_id"], "hop_distance": item["hop_distance"], "path": item["path"]}
            for item in impact["potential_impact_set"]
        ]
        # Verify deterministic (hop_distance, node_id) ordering in engine output
        assert actual_set == sorted(actual_set, key=lambda x: (x["hop_distance"], x["node_id"]))
        expected_sorted = sorted(
            case["potential_impact_set"], key=lambda x: (x["hop_distance"], x["node_id"])
        )
        assert actual_set == expected_sorted


def test_change_impact_supports_depth_limits_unlimited_and_cycles() -> None:
    graph = _build_normalized_java_mini()
    target = "src/main/java/com/example/core/Identifiable.java"

    hop0 = analyze_change_impact(graph, target, max_hops=0)
    assert hop0["total_impacted_nodes"] == 0

    hop1 = analyze_change_impact(graph, target, max_hops=1)
    assert [i["node_id"] for i in hop1["potential_impact_set"]] == [
        "src/main/java/com/example/core/BaseEntity.java"
    ]
    assert hop1["direct_impact_count"] == 1
    assert hop1["indirect_impact_count"] == 0

    unlimited = analyze_change_impact(graph, target, max_hops=None)
    assert unlimited["total_impacted_nodes"] == 4
    assert unlimited["direct_impact_count"] == 1
    assert unlimited["indirect_impact_count"] == 3

    # Target inside a cycle (OrderService <-> BillingService) must terminate without self-inclusion or duplicates
    cyclic_target = "src/main/java/com/example/service/OrderService.java"
    cyclic_impact = analyze_change_impact(graph, cyclic_target, max_hops=None)
    impacted_ids = [i["node_id"] for i in cyclic_impact["potential_impact_set"]]
    assert cyclic_target not in impacted_ids
    assert len(impacted_ids) == len(set(impacted_ids))
    assert set(impacted_ids) == {
        "src/main/java/com/example/billing/BillingService.java",
        "src/main/java/com/example/api/OrderController.java",
    }


# ==============================================================================
# PART F — GRAPH FILTERING
# ==============================================================================


def test_graph_filtering_preserves_original_and_supports_all_dimensions() -> None:
    mixed = _build_normalized_mixed_mini()
    snapshot_before = copy.deepcopy(mixed)

    # 1. Language filter
    py_only = filter_graph(mixed, languages=("python",))
    assert all(n["language"] == "python" for n in py_only["nodes"])
    assert len(py_only["nodes"]) > 0

    # 2. Node-type & relationship filter
    file_deps = filter_graph(mixed, node_kinds=("file",), edge_kinds=("depends_on",))
    assert all(n["kind"] == "file" for n in file_deps["nodes"])
    assert all(e["kind"] == "depends_on" for e in file_deps["edges"])
    assert len(file_deps["nodes"]) == 7
    assert len(file_deps["edges"]) == 6

    # 3. File path filter
    router_only = filter_graph(mixed, file_path="java-gateway/com/polyglot/service/TaskRouter.java")
    assert len(router_only["nodes"]) > 0
    assert all(
        n["file_path"] == "java-gateway/com/polyglot/service/TaskRouter.java"
        for n in router_only["nodes"]
    )

    # 4. Neighborhood depth filter
    focus = "java-gateway/com/polyglot/model/BaseTask.java"
    depth0 = filter_graph(
        mixed, node_kinds=("file",), edge_kinds=("depends_on",), focus_node_id=focus, depth=0
    )
    assert [n["id"] for n in depth0["nodes"]] == [focus]

    depth1 = filter_graph(
        mixed, node_kinds=("file",), edge_kinds=("depends_on",), focus_node_id=focus, depth=1
    )
    assert {n["id"] for n in depth1["nodes"]} == {
        "java-gateway/com/polyglot/model/BaseTask.java",
        "java-gateway/com/polyglot/service/TaskRouter.java",
    }

    # Original graph must never be mutated
    assert mixed == snapshot_before


def test_int1_deterministic_fixture_exact_degrees_cycles_and_granularities() -> None:
    """Verify INT-1 entity granularities, exact degrees, deduplication, and cycles across all 5 edge kinds."""
    fixture = {
        "schema_version": "1.0.0",
        "project_id": "int1-det",
        "project_metadata": {"name": "INT-1 Deterministic Fixture", "languages": ["java", "python"]},
        "nodes": [
            {"id": "project::int1-det", "name": "int1-det", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "a.py", "name": "a.py", "kind": "file", "language": "python", "file_path": "a.py", "start_line": 1, "end_line": 10},
            {"id": "b.py", "name": "b.py", "kind": "file", "language": "python", "file_path": "b.py", "start_line": 1, "end_line": 10},
            {"id": "App.java", "name": "App.java", "kind": "file", "language": "java", "file_path": "App.java", "start_line": 1, "end_line": 15},
            {"id": "python::mod::a", "name": "a", "kind": "module", "language": "python", "file_path": "a.py", "start_line": 1, "end_line": 10},
            {"id": "IContract.java::IContract", "name": "IContract", "kind": "interface", "language": "java", "file_path": "IContract.java", "start_line": 1, "end_line": 3},
            {"id": "Base.java::Base", "name": "Base", "kind": "class", "language": "java", "file_path": "Base.java", "start_line": 1, "end_line": 10},
            {"id": "App.java::App", "name": "App", "kind": "class", "language": "java", "file_path": "App.java", "start_line": 1, "end_line": 15},
            {"id": "a.py::fn_x", "name": "fn_x", "kind": "function", "language": "python", "file_path": "a.py", "start_line": 2, "end_line": 5},
            {"id": "b.py::fn_y", "name": "fn_y", "kind": "function", "language": "python", "file_path": "b.py", "start_line": 2, "end_line": 5},
            {"id": "Base.java::Base.init(0)", "name": "init", "kind": "method", "language": "java", "file_path": "Base.java", "start_line": 3, "end_line": 6},
            {"id": "App.java::App.run(0)", "name": "run", "kind": "method", "language": "java", "file_path": "App.java", "start_line": 4, "end_line": 9},
        ],
        "edges": [
            # contains noise (must never affect dependency metrics or cycles)
            {"source": "project::int1-det", "target": "a.py", "kind": "contains", "evidence_file": "a.py", "evidence_line": 1, "confidence": "static"},
            {"source": "a.py", "target": "a.py::fn_x", "kind": "contains", "evidence_file": "a.py", "evidence_line": 2, "confidence": "static"},
            # depends_on (file cycle a.py <-> b.py plus App.java -> a.py)
            {"source": "a.py", "target": "b.py", "kind": "depends_on", "evidence_file": "a.py", "evidence_line": 1, "confidence": "static"},
            {"source": "b.py", "target": "a.py", "kind": "depends_on", "evidence_file": "b.py", "evidence_line": 1, "confidence": "static"},
            {"source": "App.java", "target": "a.py", "kind": "depends_on", "evidence_file": "App.java", "evidence_line": 1, "confidence": "static"},
            # imports
            {"source": "b.py", "target": "python::mod::a", "kind": "imports", "evidence_file": "b.py", "evidence_line": 1, "confidence": "static"},
            {"source": "App.java", "target": "Base.java::Base", "kind": "imports", "evidence_file": "App.java", "evidence_line": 1, "confidence": "static"},
            {"source": "a.py", "target": "b.py::fn_y", "kind": "imports", "evidence_file": "a.py", "evidence_line": 1, "confidence": "static"},
            # calls (includes duplicate edge + fn_x <-> fn_y cycle)
            {"source": "App.java::App.run(0)", "target": "Base.java::Base.init(0)", "kind": "calls", "evidence_file": "App.java", "evidence_line": 5, "confidence": "static"},
            {"source": "App.java::App.run(0)", "target": "Base.java::Base.init(0)", "kind": "calls", "evidence_file": "App.java", "evidence_line": 6, "confidence": "static"},
            {"source": "Base.java::Base.init(0)", "target": "a.py::fn_x", "kind": "calls", "evidence_file": "Base.java", "evidence_line": 4, "confidence": "static"},
            {"source": "a.py::fn_x", "target": "b.py::fn_y", "kind": "calls", "evidence_file": "a.py", "evidence_line": 3, "confidence": "static"},
            {"source": "b.py::fn_y", "target": "a.py::fn_x", "kind": "calls", "evidence_file": "b.py", "evidence_line": 3, "confidence": "static"},
            # inherits & implements
            {"source": "App.java::App", "target": "Base.java::Base", "kind": "inherits", "evidence_file": "App.java", "evidence_line": 1, "confidence": "static"},
            {"source": "Base.java::Base", "target": "IContract.java::IContract", "kind": "implements", "evidence_file": "Base.java", "evidence_line": 1, "confidence": "static"},
            {"source": "App.java::App", "target": "IContract.java::IContract", "kind": "implements", "evidence_file": "App.java", "evidence_line": 1, "confidence": "static"},
        ],
    }

    dep = compute_metrics(fixture, edge_kind="depends_on")
    assert {m["kind"] for m in dep["node_metrics"]} == {"file"}
    assert dep["summary"]["cycle_count"] == 1
    assert [c["members"] for c in dep["cycles"]] == [["a.py", "b.py"]]
    assert (dep["node_metrics_by_id"]["a.py"]["in_degree"], dep["node_metrics_by_id"]["a.py"]["out_degree"], dep["node_metrics_by_id"]["a.py"]["in_cycle"]) == (2, 1, True)
    assert (dep["node_metrics_by_id"]["b.py"]["in_degree"], dep["node_metrics_by_id"]["b.py"]["out_degree"], dep["node_metrics_by_id"]["b.py"]["in_cycle"]) == (1, 1, True)
    assert (dep["node_metrics_by_id"]["App.java"]["in_degree"], dep["node_metrics_by_id"]["App.java"]["out_degree"], dep["node_metrics_by_id"]["App.java"]["in_cycle"]) == (0, 1, False)

    imp = compute_metrics(fixture, edge_kind="imports")
    assert {m["kind"] for m in imp["node_metrics"]}.issubset({"file", "module", "package", "class", "interface", "function"})
    assert all(m["kind"] not in ("project", "method") for m in imp["node_metrics"])
    assert imp["summary"]["cycle_count"] == 0
    assert (imp["node_metrics_by_id"]["b.py"]["in_degree"], imp["node_metrics_by_id"]["b.py"]["out_degree"]) == (0, 1)
    assert (imp["node_metrics_by_id"]["python::mod::a"]["in_degree"], imp["node_metrics_by_id"]["python::mod::a"]["out_degree"]) == (1, 0)
    assert (imp["node_metrics_by_id"]["Base.java::Base"]["in_degree"], imp["node_metrics_by_id"]["Base.java::Base"]["out_degree"]) == (1, 0)
    assert (imp["node_metrics_by_id"]["b.py::fn_y"]["in_degree"], imp["node_metrics_by_id"]["b.py::fn_y"]["out_degree"]) == (1, 0)

    calls = compute_metrics(fixture, edge_kind="calls")
    assert {m["kind"] for m in calls["node_metrics"]} == {"function", "method"}
    assert calls["summary"]["cycle_count"] == 1
    assert [c["members"] for c in calls["cycles"]] == [["a.py::fn_x", "b.py::fn_y"]]
    assert (calls["node_metrics_by_id"]["App.java::App.run(0)"]["in_degree"], calls["node_metrics_by_id"]["App.java::App.run(0)"]["out_degree"], calls["node_metrics_by_id"]["App.java::App.run(0)"]["in_cycle"]) == (0, 1, False)
    assert (calls["node_metrics_by_id"]["Base.java::Base.init(0)"]["in_degree"], calls["node_metrics_by_id"]["Base.java::Base.init(0)"]["out_degree"], calls["node_metrics_by_id"]["Base.java::Base.init(0)"]["in_cycle"]) == (1, 1, False)
    assert (calls["node_metrics_by_id"]["a.py::fn_x"]["in_degree"], calls["node_metrics_by_id"]["a.py::fn_x"]["out_degree"], calls["node_metrics_by_id"]["a.py::fn_x"]["in_cycle"]) == (2, 1, True)
    assert (calls["node_metrics_by_id"]["b.py::fn_y"]["in_degree"], calls["node_metrics_by_id"]["b.py::fn_y"]["out_degree"], calls["node_metrics_by_id"]["b.py::fn_y"]["in_cycle"]) == (1, 1, True)

    inh = compute_metrics(fixture, edge_kind="inherits")
    assert {m["kind"] for m in inh["node_metrics"]} == {"class", "interface"}
    assert inh["summary"]["cycle_count"] == 0
    assert (inh["node_metrics_by_id"]["App.java::App"]["in_degree"], inh["node_metrics_by_id"]["App.java::App"]["out_degree"]) == (0, 1)
    assert (inh["node_metrics_by_id"]["Base.java::Base"]["in_degree"], inh["node_metrics_by_id"]["Base.java::Base"]["out_degree"]) == (1, 0)
    assert (inh["node_metrics_by_id"]["IContract.java::IContract"]["in_degree"], inh["node_metrics_by_id"]["IContract.java::IContract"]["out_degree"]) == (0, 0)

    impl = compute_metrics(fixture, edge_kind="implements")
    assert {m["kind"] for m in impl["node_metrics"]} == {"class", "interface"}
    assert impl["summary"]["cycle_count"] == 0
    assert (impl["node_metrics_by_id"]["IContract.java::IContract"]["in_degree"], impl["node_metrics_by_id"]["IContract.java::IContract"]["out_degree"]) == (2, 0)
    assert (impl["node_metrics_by_id"]["Base.java::Base"]["in_degree"], impl["node_metrics_by_id"]["Base.java::Base"]["out_degree"]) == (0, 1)
    assert (impl["node_metrics_by_id"]["App.java::App"]["in_degree"], impl["node_metrics_by_id"]["App.java::App"]["out_degree"]) == (0, 1)
