"""Comprehensive FastAPI endpoint tests for CodeAtlas Python Analysis Service (Phase 4B)."""

from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

PYTHON_SERVICE_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = PYTHON_SERVICE_ROOT.parent
SCHEMA_DIR = REPO_ROOT / "shared" / "graph-schema"
SAMPLE_REPOS = REPO_ROOT / "sample-repositories"
FIXTURES_DIR = SCHEMA_DIR / "fixtures"
JAVA_ACTUAL_ARTIFACT = (
    REPO_ROOT / "java-backend" / "target" / "test-artifacts" / "java-sample-mini.actual-graph.json"
)

if str(PYTHON_SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(PYTHON_SERVICE_ROOT))
if str(SCHEMA_DIR) not in sys.path:
    sys.path.insert(0, str(SCHEMA_DIR))

from app.config import Settings, get_settings  # noqa: E402
from app.main import app, create_app  # noqa: E402
from validator import validate_graph_document  # noqa: E402

client = TestClient(app)


def _read_py_files(root: Path) -> list[dict[str, str]]:
    files = []
    for path in sorted(root.rglob("*.py")):
        rel = path.relative_to(root).as_posix()
        files.append({"file_path": rel, "content": path.read_text(encoding="utf-8")})
    return files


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


def _edge_sig(edge: dict) -> tuple:
    return (
        edge["source"],
        edge["target"],
        edge["kind"],
        edge.get("evidence_file"),
        edge.get("evidence_line"),
        tuple(edge.get("derived_from") or []),
    )


def _assert_error_envelope(response, expected_status: int, expected_error: str | None = None) -> dict:
    assert response.status_code == expected_status
    body = response.json()
    assert body["status"] == expected_status
    assert "error" in body and isinstance(body["error"], str)
    assert "detail" in body
    assert "timestamp" in body and body["timestamp"].endswith("Z")
    if expected_error is not None:
        assert body["error"] == expected_error
    return body


# ==============================================================================
# 1 & 2. APPLICATION INITIALIZATION, CORS & HEALTH
# ==============================================================================


def test_fastapi_app_initialization_routes_and_cors() -> None:
    custom_app = create_app(
        Settings(
            cors_allow_origins=("http://localhost:8080", "http://localhost:5173"),
            log_level="WARNING",
        )
    )
    assert custom_app.title == "CodeAtlas Python Analysis Service"
    registered_paths = set(custom_app.openapi()["paths"].keys())
    for expected_path in (
        "/",
        "/health",
        "/internal/analyze",
        "/internal/metrics",
        "/internal/cycles",
        "/internal/impact",
        "/internal/filter",
        "/internal/report",
    ):
        assert expected_path in registered_paths

    local_client = TestClient(custom_app)
    root_resp = local_client.get("/")
    assert root_resp.status_code == 200
    assert root_resp.json() == {"message": "CodeAtlas API is running successfully"}
    preflight = local_client.options(
        "/internal/analyze",
        headers={
            "Origin": "http://localhost:8080",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == "http://localhost:8080"


def test_health_endpoint_returns_up_and_versions() -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "UP"
    assert body["service"] == "codeatlas-python-service"
    assert body["schema_version"] == "1.0.0"
    assert "version" in body
    assert "python_version" in body
    assert "fastapi_version" in body
    assert "networkx_version" in body
    assert body["timestamp"].endswith("Z")


# ==============================================================================
# 3, 4, 5 & 6. REPOSITORY ANALYSIS, GRAPH STRUCTURE & SCHEMA VALIDATION
# ==============================================================================


def test_internal_analyze_python_sample_matches_expected_fixture_and_schema() -> None:
    expected_py = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )

    # Via python_files payload (Spring Boot contract)
    py_resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "python-sample-mini",
            "project_name": "Python Sample Mini",
            "run_id": "run_py_1",
            "python_files": _read_py_files(SAMPLE_REPOS / "python-sample-mini"),
            "java_graph": {"nodes": [], "edges": []},
        },
    )
    assert py_resp.status_code == 200
    py_data = py_resp.json()

    assert validate_graph_document(py_data["graph"]) == []
    assert {_node_sig(n) for n in py_data["nodes"]} == {_node_sig(n) for n in expected_py["nodes"]}
    assert {_edge_sig(e) for e in py_data["edges"]} == {_edge_sig(e) for e in expected_py["edges"]}
    assert py_data["nodes"] == py_data["graph"]["nodes"]
    assert py_data["edges"] == py_data["graph"]["edges"]
    assert py_data["summary"]["cycle_count"] == 1
    assert py_data["cycles"][0]["members"] == ["app/audit.py", "app/auth.py"]
    assert py_data["diagnostics"]["parsed_python_files"] == 5
    assert py_data["diagnostics"]["failed_python_files"] == 0

    # Via workspace_path directory analysis (explicitly permitted & confined to SAMPLE_REPOS)
    ws_client = TestClient(
        create_app(Settings(allow_workspace_path=True, allowed_workspace_root=str(SAMPLE_REPOS)))
    )
    ws_resp = ws_client.post(
        "/internal/analyze",
        json={
            "project_id": "python-sample-mini",
            "project_name": "Python Sample Mini",
            "run_id": "run_py_ws",
            "workspace_path": str(SAMPLE_REPOS / "python-sample-mini"),
        },
    )
    assert ws_resp.status_code == 200
    ws_data = ws_resp.json()
    assert validate_graph_document(ws_data["graph"]) == []
    assert {_node_sig(n) for n in ws_data["nodes"]} == {_node_sig(n) for n in expected_py["nodes"]}
    assert {_edge_sig(e) for e in ws_data["edges"]} == {_edge_sig(e) for e in expected_py["edges"]}


def test_internal_analyze_python_only_and_java_only_and_mixed() -> None:
    # 1. Python-only
    py_resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "python-sample-mini",
            "project_name": "Python Sample Mini",
            "run_id": "run_py_1",
            "python_files": _read_py_files(SAMPLE_REPOS / "python-sample-mini"),
        },
    )
    assert py_resp.status_code == 200
    py_data = py_resp.json()
    assert validate_graph_document(py_data["graph"]) == []
    assert py_data["summary"]["cycle_count"] == 1
    assert py_data["cycles"][0]["members"] == ["app/audit.py", "app/auth.py"]
    assert py_data["diagnostics"]["parsed_python_files"] == 5

    # 2. Java-only
    java_actual = json.loads(JAVA_ACTUAL_ARTIFACT.read_text(encoding="utf-8"))
    java_resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "java-sample-mini",
            "project_name": "Java Sample Mini",
            "run_id": "run_java_1",
            "python_files": [],
            "java_graph": java_actual,
        },
    )
    assert java_resp.status_code == 200
    java_data = java_resp.json()
    assert validate_graph_document(java_data["graph"]) == []
    assert java_data["summary"]["cycle_count"] == 1
    assert java_data["cycles"][0]["members"] == [
        "src/main/java/com/example/billing/BillingService.java",
        "src/main/java/com/example/service/OrderService.java",
    ]

    # 3. Mixed-language (also verifies minimal {nodes, edges} java_graph contract)
    expected_mixed = json.loads(
        (FIXTURES_DIR / "mixed-polyglot-mini.expected-graph.json").read_text(encoding="utf-8")
    )
    java_nodes = [n for n in expected_mixed["nodes"] if n["language"] in ("java", "system")]
    java_ids = {n["id"] for n in java_nodes}
    java_edges = [
        e
        for e in expected_mixed["edges"]
        if e["kind"] != "depends_on" and e["source"] in java_ids and e["target"] in java_ids
    ]
    mixed_resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "mixed-polyglot-mini",
            "project_name": "Mixed Polyglot Mini",
            "python_files": _read_py_files(SAMPLE_REPOS / "mixed-polyglot-mini"),
            "java_graph": {
                "nodes": java_nodes,
                "edges": java_edges,
            },
        },
    )
    assert mixed_resp.status_code == 200
    mixed_data = mixed_resp.json()
    assert validate_graph_document(mixed_data["graph"]) == []
    assert mixed_data["summary"]["cycle_count"] == 2
    assert mixed_data["graph"]["project_metadata"]["languages"] == ["java", "python"]
    assert {_node_sig(n) for n in mixed_data["nodes"]} == {_node_sig(n) for n in expected_mixed["nodes"]}
    assert {_edge_sig(e) for e in mixed_data["edges"]} == {_edge_sig(e) for e in expected_mixed["edges"]}


# ==============================================================================
# 7, 8, 9 & 10. CYCLES, METRICS, CHANGE-IMPACT, FILTERING & REPORT
# ==============================================================================


def test_internal_cycles_and_metrics_match_expected_analysis_fixtures() -> None:
    expected_py_graph = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )
    expected_py_analysis = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-analysis.json").read_text(encoding="utf-8")
    )

    # Dedicated /internal/cycles endpoint
    cyc_resp = client.post(
        "/internal/cycles",
        json={"graph": expected_py_graph, "edge_kinds": ["depends_on"]},
    )
    assert cyc_resp.status_code == 200
    cyc_data = cyc_resp.json()
    assert cyc_data["cycle_count"] == 1
    assert cyc_data["cycles"][0]["members"] == expected_py_analysis["expected_cycles"][0]["members"]
    assert cyc_data["cycles"][0]["cycle_path"][0] == cyc_data["cycles"][0]["cycle_path"][-1]
    assert cyc_data["cycles"][0]["is_self_loop"] is False

    # Dedicated /internal/metrics endpoint
    m_resp = client.post(
        "/internal/metrics",
        json={"graph": expected_py_graph, "edge_kind": "depends_on", "node_kinds": ["file"]},
    )
    assert m_resp.status_code == 200
    m_data = m_resp.json()
    assert m_data["summary"]["cycle_count"] == 1
    assert m_data["summary"]["nodes_in_cycles"] == 2
    assert "not proof of poor design" in m_data["caveat"].lower()

    by_id = m_data["node_metrics_by_id"]
    for file_id, exp_vals in expected_py_analysis["expected_file_metrics"].items():
        actual = by_id[file_id]
        assert actual["in_degree"] == exp_vals["in_degree"]
        assert actual["out_degree"] == exp_vals["out_degree"]
        assert actual["total_degree"] == exp_vals["in_degree"] + exp_vals["out_degree"]
        assert actual["in_cycle"] == exp_vals["in_cycle"]


def test_internal_impact_and_filtering_and_report_endpoints() -> None:
    expected_mixed_graph = json.loads(
        (FIXTURES_DIR / "mixed-polyglot-mini.expected-graph.json").read_text(encoding="utf-8")
    )
    expected_mixed_analysis = json.loads(
        (FIXTURES_DIR / "mixed-polyglot-mini.expected-analysis.json").read_text(encoding="utf-8")
    )

    # Impact cases from expected analysis fixture
    for case in expected_mixed_analysis["expected_change_impact_sets"]:
        imp_resp = client.post(
            "/internal/impact",
            json={
                "graph": expected_mixed_graph,
                "target_node_id": case["target_node_id"],
                "max_hops": case["max_hops"],
                "edge_kinds": [case["edge_kind"]],
            },
        )
        assert imp_resp.status_code == 200
        imp_data = imp_resp.json()
        assert imp_data["label"] == "POTENTIAL IMPACT SET"
        assert "not guaranteed" in imp_data["disclaimer"].lower()
        actual_set = [
            {"node_id": item["node_id"], "hop_distance": item["hop_distance"], "path": item["path"]}
            for item in imp_data["potential_impact_set"]
        ]
        expected_sorted = sorted(
            case["potential_impact_set"], key=lambda x: (x["hop_distance"], x["node_id"])
        )
        assert actual_set == expected_sorted
        for item in imp_data["potential_impact_set"]:
            assert len(item["evidence_steps"]) == item["hop_distance"]
            assert "from" in item["evidence_steps"][0]

    # Unlimited hops (max_hops=None) and 0-hop boundary
    hop0 = client.post(
        "/internal/impact",
        json={
            "graph": expected_mixed_graph,
            "target_node_id": "py-worker/worker/base_job.py",
            "max_hops": 0,
        },
    )
    assert hop0.status_code == 200
    assert hop0.json()["total_impacted_nodes"] == 0

    unlimited = client.post(
        "/internal/impact",
        json={
            "graph": expected_mixed_graph,
            "target_node_id": "py-worker/worker/base_job.py",
            "max_hops": None,
        },
    )
    assert unlimited.status_code == 200
    assert unlimited.json()["total_impacted_nodes"] == 2

    # Filtering across languages, kinds, search, and neighborhood depth
    py_filter = client.post(
        "/internal/filter",
        json={
            "graph": expected_mixed_graph,
            "languages": ["python"],
            "node_kinds": ["file"],
            "edge_kinds": ["depends_on"],
        },
    )
    assert py_filter.status_code == 200
    py_filtered_data = py_filter.json()
    assert len(py_filtered_data["nodes"]) == 4
    assert all(n["language"] == "python" and n["kind"] == "file" for n in py_filtered_data["nodes"])
    assert all(e["kind"] == "depends_on" for e in py_filtered_data["edges"])

    neighborhood = client.post(
        "/internal/filter",
        json={
            "graph": expected_mixed_graph,
            "node_kinds": ["file"],
            "edge_kinds": ["depends_on"],
            "focus_node_id": "py-worker/worker/base_job.py",
            "depth": 1,
        },
    )
    assert neighborhood.status_code == 200
    assert {n["id"] for n in neighborhood.json()["nodes"]} == {
        "py-worker/worker/base_job.py",
        "py-worker/worker/task_runner.py",
    }

    # Report
    rep_resp = client.post(
        "/internal/report",
        json={
            "graph": expected_mixed_graph,
            "target_node_id": "py-worker/worker/base_job.py",
            "max_hops": 2,
        },
    )
    assert rep_resp.status_code == 200
    rep_data = rep_resp.json()
    assert rep_data["summary"]["cycle_count"] == 2
    assert rep_data["impact"]["total_impacted_nodes"] == 2


def test_internal_metrics_impact_filter_and_report_endpoints() -> None:
    expected_py = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )

    m_resp = client.post("/internal/metrics", json={"graph": expected_py, "edge_kind": "depends_on"})
    assert m_resp.status_code == 200
    assert m_resp.json()["summary"]["cycle_count"] == 1

    bad_m = client.post("/internal/metrics", json={"graph": expected_py, "edge_kind": "contains"})
    assert bad_m.status_code == 400

    imp_resp = client.post(
        "/internal/impact",
        json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 3},
    )
    assert imp_resp.status_code == 200
    imp_data = imp_resp.json()
    assert imp_data["label"] == "POTENTIAL IMPACT SET"
    assert imp_data["total_impacted_nodes"] == 3

    missing_imp = client.post(
        "/internal/impact",
        json={"graph": expected_py, "target_node_id": "missing.py", "max_hops": 2},
    )
    assert missing_imp.status_code == 404

    flt_resp = client.post(
        "/internal/filter",
        json={"graph": expected_py, "node_kinds": ["file"], "edge_kinds": ["depends_on"]},
    )
    assert flt_resp.status_code == 200
    assert len(flt_resp.json()["nodes"]) == 5
    assert len(flt_resp.json()["edges"]) == 4

    rep_resp = client.post(
        "/internal/report",
        json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 2},
    )
    assert rep_resp.status_code == 200
    rep_data = rep_resp.json()
    assert rep_data["summary"]["cycle_count"] == 1
    assert rep_data["impact"]["total_impacted_nodes"] == 3


# ==============================================================================
# 11, 12 & 13. INVALID REQUESTS, WORKSPACE ERRORS & ERROR RESPONSES
# ==============================================================================


def test_internal_analyze_handles_malformed_python_and_rejects_traversal() -> None:
    malformed_resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "malformed-py",
            "python_files": [
                {"file_path": "ok.py", "content": "def f():\n    return 1\n"},
                {"file_path": "broken.py", "content": "def bad(:\n    pass\n"},
            ],
        },
    )
    assert malformed_resp.status_code == 200
    body = malformed_resp.json()
    assert body["diagnostics"]["parsed_python_files"] == 1
    assert body["diagnostics"]["failed_python_files"] == 1
    assert len(body["diagnostics"]["python_parse_errors"]) == 1

    # Path traversal rejected by Pydantic validator (422)
    traversal_resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "traversal-test",
            "python_files": [{"file_path": "../escape.py", "content": "x = 1"}],
        },
    )
    _assert_error_envelope(traversal_resp, 422, "VALIDATION_ERROR")

    # Empty analyze request rejected (400)
    empty_resp = client.post(
        "/internal/analyze",
        json={"project_id": "empty-test", "python_files": []},
    )
    _assert_error_envelope(empty_resp, 400, "BAD_REQUEST")


def test_missing_or_invalid_workspace_and_unsupported_files_handling(tmp_path: Path) -> None:
    ws_client = TestClient(
        create_app(Settings(allow_workspace_path=True, allowed_workspace_root=str(tmp_path)))
    )

    # 1. Missing workspace path -> 400
    missing_ws = ws_client.post(
        "/internal/analyze",
        json={"project_id": "missing-ws", "workspace_path": str(tmp_path / "does-not-exist")},
    )
    _assert_error_envelope(missing_ws, 400, "BAD_REQUEST")

    # 2. File passed as workspace_path -> 400
    not_a_dir = tmp_path / "single.py"
    not_a_dir.write_text("x = 1\n", encoding="utf-8")
    file_ws = ws_client.post(
        "/internal/analyze",
        json={"project_id": "file-ws", "workspace_path": str(not_a_dir)},
    )
    _assert_error_envelope(file_ws, 400, "BAD_REQUEST")

    # 3. Mutually exclusive workspace_path + python_files -> 400
    both_ws = ws_client.post(
        "/internal/analyze",
        json={
            "project_id": "both-ws",
            "workspace_path": str(tmp_path),
            "python_files": [{"file_path": "a.py", "content": "x = 1\n"}],
        },
    )
    _assert_error_envelope(both_ws, 400, "BAD_REQUEST")

    # 4. Workspace with only unsupported files -> 400
    unsupported_only = tmp_path / "unsupported_only"
    unsupported_only.mkdir()
    (unsupported_only / "app.js").write_text("console.log(1);\n", encoding="utf-8")
    no_supported_ws = ws_client.post(
        "/internal/analyze",
        json={"project_id": "no-py-ws", "workspace_path": str(unsupported_only)},
    )
    _assert_error_envelope(no_supported_ws, 400, "BAD_REQUEST")

    # 5. Workspace with unsupported + partially malformed + valid Python files -> 200 with warnings
    mixed_ws = tmp_path / "partial_ws"
    mixed_ws.mkdir()
    (mixed_ws / "good.py").write_text("def greet():\n    return 'hi'\n", encoding="utf-8")
    (mixed_ws / "broken.py").write_text("def broken(:\n    pass\n", encoding="utf-8")
    (mixed_ws / "extra.js").write_text("export const x = 1;\n", encoding="utf-8")

    partial_resp = ws_client.post(
        "/internal/analyze",
        json={"project_id": "partial-ws", "workspace_path": str(mixed_ws)},
    )
    assert partial_resp.status_code == 200
    partial_data = partial_resp.json()
    assert validate_graph_document(partial_data["graph"]) == []
    assert partial_data["diagnostics"]["parsed_python_files"] == 1
    assert partial_data["diagnostics"]["failed_python_files"] == 1
    assert partial_data["diagnostics"]["unsupported_files_skipped"] == 1
    warning_categories = {w["category"] for w in partial_data["diagnostics"]["warnings"]}
    assert "MALFORMED_FILE" in warning_categories
    assert "UNSUPPORTED_FILE" in warning_categories

    # 6. All Python files malformed -> 422
    all_broken = client.post(
        "/internal/analyze",
        json={
            "project_id": "all-broken",
            "python_files": [{"file_path": "broken.py", "content": "def bad(:\n"}],
        },
    )
    _assert_error_envelope(all_broken, 422, "UNPROCESSABLE_ENTITY")


def test_invalid_requests_conflicts_and_error_responses() -> None:
    expected_py = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )

    # Invalid JSON / missing required field -> 422 VALIDATION_ERROR
    bad_payload = client.post("/internal/analyze", json={"python_files": []})
    _assert_error_envelope(bad_payload, 422, "VALIDATION_ERROR")

    # Invalid filter enum -> 422 VALIDATION_ERROR
    bad_filter = client.post(
        "/internal/filter",
        json={"graph": expected_py, "languages": ["rust"]},
    )
    _assert_error_envelope(bad_filter, 422, "VALIDATION_ERROR")

    # Missing focus node in filter -> 404 NOT_FOUND
    missing_focus = client.post(
        "/internal/filter",
        json={"graph": expected_py, "focus_node_id": "nonexistent.py", "depth": 1},
    )
    _assert_error_envelope(missing_focus, 404, "NOT_FOUND")

    # Invalid edge_kinds in impact / cycles -> 400 BAD_REQUEST
    bad_impact_edge = client.post(
        "/internal/impact",
        json={"graph": expected_py, "target_node_id": "app/models.py", "edge_kinds": ["contains"]},
    )
    _assert_error_envelope(bad_impact_edge, 400, "BAD_REQUEST")

    bad_cycle_edge = client.post(
        "/internal/cycles",
        json={"graph": expected_py, "edge_kinds": []},
    )
    _assert_error_envelope(bad_cycle_edge, 400, "BAD_REQUEST")

    # Invalid graph document -> 422 UNPROCESSABLE_ENTITY
    bad_graph = client.post(
        "/internal/metrics",
        json={"graph": {"schema_version": "1.0.0", "project_id": "broken"}},
    )
    _assert_error_envelope(bad_graph, 422, "UNPROCESSABLE_ENTITY")

    # Conflicting Java + Python node definition -> 409 CONFLICT
    conflict_doc = copy.deepcopy(expected_py)
    conflict_doc["nodes"][1]["end_line"] = 9999
    conflict_resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "conflict-project",
            "python_files": _read_py_files(SAMPLE_REPOS / "python-sample-mini"),
            "java_graph": conflict_doc,
        },
    )
    _assert_error_envelope(conflict_resp, 409, "CONFLICT")

    # Unhandled 500 error never leaks stack trace
    err_app = create_app()

    @err_app.get("/internal/_boom")
    def _boom() -> None:
        raise RuntimeError("sensitive local stack detail")

    err_client = TestClient(err_app, raise_server_exceptions=False)
    boom_resp = err_client.get("/internal/_boom")
    boom_body = _assert_error_envelope(boom_resp, 500, "INTERNAL_ERROR")
    assert "sensitive local stack detail" not in boom_body["detail"]


def test_enable_docs_false_hides_swagger_and_openapi_endpoints() -> None:
    hardened_app = create_app(Settings(enable_api_docs=False))
    hardened_client = TestClient(hardened_app)
    assert hardened_client.get("/health").status_code == 200
    assert hardened_client.get("/docs").status_code == 404
    assert hardened_client.get("/openapi.json").status_code == 404


def test_internal_metrics_defaults_node_kinds_by_edge_kind_and_handles_cycles() -> None:
    expected_java = json.loads(
        (FIXTURES_DIR / "java-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )

    for edge_kind, node_id, exp_in, exp_out in (
        ("depends_on", "src/main/java/com/example/service/OrderService.java", 2, 2),
        ("imports", "src/main/java/com/example/service/OrderService.java::OrderService", 2, 0),
        ("inherits", "src/main/java/com/example/core/BaseEntity.java::BaseEntity", 1, 0),
        ("implements", "src/main/java/com/example/core/Identifiable.java::Identifiable", 1, 0),
        ("calls", "src/main/java/com/example/service/OrderService.java::OrderService.createOrder(2)", 1, 1),
    ):
        resp = client.post(
            "/internal/metrics",
            json={"graph": expected_java, "edge_kind": edge_kind},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["analysis_edge_kind"] == edge_kind
        metric = body["node_metrics_by_id"][node_id]
        assert metric["in_degree"] == exp_in
        assert metric["out_degree"] == exp_out

    expected_py = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )
    empty_impl = client.post(
        "/internal/metrics",
        json={"graph": expected_py, "edge_kind": "implements"},
    )
    assert empty_impl.status_code == 200
    empty_body = empty_impl.json()
    assert empty_body["summary"]["cycle_count"] == 0
    assert all(row["total_degree"] == 0 for row in empty_body["node_metrics"])

    # Calls SCC cycle with omitted node_kinds exposes cycle membership on method/function nodes
    call_cycle_graph = {
        "schema_version": "1.0.0",
        "project_id": "api-call-cycle",
        "project_metadata": {"name": "API Call Cycle", "languages": ["python"]},
        "nodes": [
            {"id": "project::api-call-cycle", "name": "api-call-cycle", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "mod.py", "name": "mod.py", "kind": "file", "language": "python", "file_path": "mod.py", "start_line": 1, "end_line": 6},
            {"id": "mod.py::ping", "name": "ping", "kind": "function", "language": "python", "file_path": "mod.py", "start_line": 1, "end_line": 3},
            {"id": "mod.py::pong", "name": "pong", "kind": "function", "language": "python", "file_path": "mod.py", "start_line": 4, "end_line": 6},
        ],
        "edges": [
            {"source": "mod.py::ping", "target": "mod.py::pong", "kind": "calls", "evidence_file": "mod.py", "evidence_line": 2, "confidence": "static"},
            {"source": "mod.py::pong", "target": "mod.py::ping", "kind": "calls", "evidence_file": "mod.py", "evidence_line": 5, "confidence": "static"},
        ],
    }
    cyc_resp = client.post("/internal/metrics", json={"graph": call_cycle_graph, "edge_kind": "calls"})
    assert cyc_resp.status_code == 200
    cyc_body = cyc_resp.json()
    assert cyc_body["summary"]["cycle_count"] == 1
    assert cyc_body["node_metrics_by_id"]["mod.py::ping"]["in_cycle"] is True
    assert cyc_body["node_metrics_by_id"]["mod.py::pong"]["in_cycle"] is True

    # Module nodes receive non-zero import degree metrics when node_kinds is omitted
    mod_import_graph = {
        "schema_version": "1.0.0",
        "project_id": "api-mod-imports",
        "project_metadata": {"name": "API Module Imports", "languages": ["python"]},
        "nodes": [
            {"id": "project::api-mod-imports", "name": "api-mod-imports", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
            {"id": "a.py", "name": "a.py", "kind": "file", "language": "python", "file_path": "a.py", "start_line": 1, "end_line": 3},
            {"id": "python::mod::pkg.mod_b", "name": "pkg.mod_b", "kind": "module", "language": "python", "file_path": "pkg/mod_b.py", "start_line": 1, "end_line": 3},
        ],
        "edges": [
            {"source": "a.py", "target": "python::mod::pkg.mod_b", "kind": "imports", "evidence_file": "a.py", "evidence_line": 1, "confidence": "static"},
        ],
    }
    mod_resp = client.post("/internal/metrics", json={"graph": mod_import_graph, "edge_kind": "imports"})
    assert mod_resp.status_code == 200
    assert mod_resp.json()["node_metrics_by_id"]["python::mod::pkg.mod_b"]["in_degree"] == 1
    assert mod_resp.json()["node_metrics_by_id"]["a.py"]["out_degree"] == 1

    # Empty nodes list fails schema validation cleanly; minimal project-only graph returns zero metrics across all edge kinds
    empty_nodes_resp = client.post(
        "/internal/metrics",
        json={
            "graph": {
                "schema_version": "1.0.0",
                "project_id": "invalid-empty",
                "project_metadata": {"name": "Invalid", "languages": ["python"]},
                "nodes": [],
                "edges": [],
            },
            "edge_kind": "depends_on",
        },
    )
    assert empty_nodes_resp.status_code == 422

    minimal_empty_graph = {
        "schema_version": "1.0.0",
        "project_id": "minimal-empty",
        "project_metadata": {"name": "Minimal Empty", "languages": ["python"]},
        "nodes": [
            {"id": "project::minimal-empty", "name": "minimal-empty", "kind": "project", "language": "system", "file_path": None, "start_line": None, "end_line": None},
        ],
        "edges": [],
    }
    for kind in ("depends_on", "imports", "inherits", "implements", "calls"):
        min_resp = client.post("/internal/metrics", json={"graph": minimal_empty_graph, "edge_kind": kind})
        assert min_resp.status_code == 200
        min_body = min_resp.json()
        assert min_body["summary"]["cycle_count"] == 0
        assert min_body["summary"]["nodes_in_cycles"] == 0
        assert min_body["cycles"] == []
        assert min_body["node_metrics"] == []


def test_internal_impact_honors_max_impact_hops_config_and_boundaries(monkeypatch) -> None:
    expected_py = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )

    try:
        # 1. Default MAX_IMPACT_HOPS (= 6): 0, 1, 3, 6, None pass; 7, 20 fail (400); -1 fails (422)
        monkeypatch.delenv("MAX_IMPACT_HOPS", raising=False)
        get_settings.cache_clear()

        for valid_hops in (0, 1, 3, 6, None):
            resp = client.post(
                "/internal/impact",
                json={
                    "graph": expected_py,
                    "target_node_id": "app/models.py",
                    "max_hops": valid_hops,
                },
            )
            assert resp.status_code == 200

        for too_large_hops in (7, 20):
            err_resp = client.post(
                "/internal/impact",
                json={
                    "graph": expected_py,
                    "target_node_id": "app/models.py",
                    "max_hops": too_large_hops,
                },
            )
            body = _assert_error_envelope(err_resp, 400, "BAD_REQUEST")
            assert "6" in body["detail"]

        neg_resp = client.post(
            "/internal/impact",
            json={
                "graph": expected_py,
                "target_node_id": "app/models.py",
                "max_hops": -1,
            },
        )
        _assert_error_envelope(neg_resp, 422, "VALIDATION_ERROR")

        # 2. Lower runtime MAX_IMPACT_HOPS to 2 -> 2 passes, 3 fails on both /impact and /report
        monkeypatch.setenv("MAX_IMPACT_HOPS", "2")
        get_settings.cache_clear()

        assert client.post(
            "/internal/impact",
            json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 2},
        ).status_code == 200

        low_err = client.post(
            "/internal/impact",
            json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 3},
        )
        low_body = _assert_error_envelope(low_err, 400, "BAD_REQUEST")
        assert "2" in low_body["detail"]

        report_err = client.post(
            "/internal/report",
            json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 3},
        )
        _assert_error_envelope(report_err, 400, "BAD_REQUEST")

        # 3. Raise runtime MAX_IMPACT_HOPS above old hardcoded cap (e.g. 10 and 25)
        monkeypatch.setenv("MAX_IMPACT_HOPS", "10")
        get_settings.cache_clear()
        assert client.post(
            "/internal/impact",
            json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 10},
        ).status_code == 200
        _assert_error_envelope(
            client.post(
                "/internal/impact",
                json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 11},
            ),
            400,
            "BAD_REQUEST",
        )

        monkeypatch.setenv("MAX_IMPACT_HOPS", "25")
        get_settings.cache_clear()
        assert client.post(
            "/internal/impact",
            json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 22},
        ).status_code == 200
        _assert_error_envelope(
            client.post(
                "/internal/impact",
                json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 26},
            ),
            400,
            "BAD_REQUEST",
        )

        # 4. Zero-hop limit (MAX_IMPACT_HOPS=0) allows 0 and rejects 1
        monkeypatch.setenv("MAX_IMPACT_HOPS", "0")
        get_settings.cache_clear()
        zero_ok = client.post(
            "/internal/impact",
            json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 0},
        )
        assert zero_ok.status_code == 200
        assert zero_ok.json()["total_impacted_nodes"] == 0
        _assert_error_envelope(
            client.post(
                "/internal/impact",
                json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 1},
            ),
            400,
            "BAD_REQUEST",
        )

        # 5. Invalid non-numeric MAX_IMPACT_HOPS env falls back to default 6; invalid request type returns 422
        monkeypatch.setenv("MAX_IMPACT_HOPS", "invalid")
        get_settings.cache_clear()
        assert client.post(
            "/internal/impact",
            json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 6},
        ).status_code == 200
        _assert_error_envelope(
            client.post(
                "/internal/impact",
                json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 7},
            ),
            400,
            "BAD_REQUEST",
        )
        _assert_error_envelope(
            client.post(
                "/internal/impact",
                json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": "not-an-int"},
            ),
            422,
            "VALIDATION_ERROR",
        )

        # 6. Explicit Settings override via create_app honors custom max_impact_hops
        override_client = TestClient(create_app(Settings(max_impact_hops=4)))
        assert override_client.post(
            "/internal/impact",
            json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 4},
        ).status_code == 200
        _assert_error_envelope(
            override_client.post(
                "/internal/impact",
                json={"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 5},
            ),
            400,
            "BAD_REQUEST",
        )
    finally:
        monkeypatch.delenv("MAX_IMPACT_HOPS", raising=False)
        get_settings.cache_clear()


def test_internal_routes_enforce_x_internal_token_while_health_stays_public(monkeypatch) -> None:
    expected_py = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )

    try:
        # 1. Local dev default (INTERNAL_API_TOKEN unset): internal endpoints accept requests without header
        monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
        get_settings.cache_clear()
        assert client.post(
            "/internal/metrics",
            json={"graph": expected_py, "edge_kind": "depends_on"},
        ).status_code == 200

        # 2. When INTERNAL_API_TOKEN is configured, /health stays open and all /internal/* endpoints enforce token
        secret = "codeatlas-internal-secret-999"
        monkeypatch.setenv("INTERNAL_API_TOKEN", secret)
        get_settings.cache_clear()

        assert client.get("/health").status_code == 200

        route_payloads = [
            (
                "/internal/analyze",
                {
                    "project_id": "auth-test",
                    "python_files": [{"file_path": "a.py", "content": "def f():\n    return 1\n"}],
                },
            ),
            ("/internal/metrics", {"graph": expected_py, "edge_kind": "depends_on"}),
            ("/internal/cycles", {"graph": expected_py, "edge_kinds": ["depends_on"]}),
            ("/internal/impact", {"graph": expected_py, "target_node_id": "app/models.py", "max_hops": 2}),
            ("/internal/filter", {"graph": expected_py, "node_kinds": ["file"]}),
            ("/internal/report", {"graph": expected_py, "edge_kind": "depends_on"}),
        ]

        for path, payload in route_payloads:
            missing = client.post(path, json=payload)
            missing_body = _assert_error_envelope(missing, 401, "UNAUTHORIZED")
            assert secret not in str(missing_body["detail"])

            wrong = client.post(path, json=payload, headers={"X-Internal-Token": "wrong-token"})
            _assert_error_envelope(wrong, 401, "UNAUTHORIZED")

            ok = client.post(path, json=payload, headers={"X-Internal-Token": secret})
            assert ok.status_code == 200
    finally:
        monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
        get_settings.cache_clear()


def test_production_startup_requires_internal_token_and_binds_loopback_by_default(monkeypatch) -> None:
    assert Settings().host == "127.0.0.1"

    with pytest.raises(RuntimeError, match="INTERNAL_API_TOKEN"):
        create_app(Settings(environment="production", internal_api_token=""))

    with pytest.raises(RuntimeError, match="INTERNAL_API_TOKEN"):
        create_app(Settings(require_internal_token=True, internal_api_token=""))

    try:
        monkeypatch.setenv("APP_ENV", "production")
        monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
        get_settings.cache_clear()
        with pytest.raises(RuntimeError, match="INTERNAL_API_TOKEN"):
            create_app()

        monkeypatch.setenv("INTERNAL_API_TOKEN", "prod-secret-token")
        get_settings.cache_clear()
        prod_client = TestClient(create_app())
        assert prod_client.get("/health").status_code == 200
        expected_py = json.loads(
            (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
        )
        _assert_error_envelope(
            prod_client.post("/internal/metrics", json={"graph": expected_py, "edge_kind": "depends_on"}),
            401,
            "UNAUTHORIZED",
        )
        ok_resp = prod_client.post(
            "/internal/metrics",
            json={"graph": expected_py, "edge_kind": "depends_on"},
            headers={"X-Internal-Token": "prod-secret-token"},
        )
        assert ok_resp.status_code == 200
    finally:
        monkeypatch.delenv("APP_ENV", raising=False)
        monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
        get_settings.cache_clear()


def test_workspace_path_disabled_by_default_and_strictly_confined_to_allowed_root(
    tmp_path: Path,
    monkeypatch,
) -> None:
    allowed_root = tmp_path / "allowed"
    allowed_repo = allowed_root / "repo"
    allowed_repo.mkdir(parents=True)
    (allowed_repo / "app.py").write_text("def ok():\n    return 1\n", encoding="utf-8")

    outside_repo = tmp_path / "outside"
    outside_repo.mkdir()
    (outside_repo / "secret.py").write_text("SECRET = 'x'\n", encoding="utf-8")

    # 1. Default configuration disables workspace_path while inline python_files continues working
    disabled_resp = client.post(
        "/internal/analyze",
        json={"project_id": "disabled-ws", "workspace_path": str(allowed_repo)},
    )
    _assert_error_envelope(disabled_resp, 403, "FORBIDDEN")

    inline_resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "inline-py",
            "python_files": [{"file_path": "app.py", "content": "def ok():\n    return 1\n"}],
        },
    )
    assert inline_resp.status_code == 200

    # 2. Enabling allow_workspace_path without allowed_workspace_root still forbids workspace_path
    no_root_client = TestClient(
        create_app(Settings(allow_workspace_path=True, allowed_workspace_root=None))
    )
    _assert_error_envelope(
        no_root_client.post(
            "/internal/analyze",
            json={"project_id": "no-root", "workspace_path": str(allowed_repo)},
        ),
        403,
        "FORBIDDEN",
    )

    # 3. With explicit allowed_workspace_root, inside succeeds while outside, nonexistent, and '..' traversal fail cleanly
    confined_client = TestClient(
        create_app(Settings(allow_workspace_path=True, allowed_workspace_root=str(allowed_root)))
    )
    ok_resp = confined_client.post(
        "/internal/analyze",
        json={"project_id": "confined-ok", "workspace_path": str(allowed_repo)},
    )
    assert ok_resp.status_code == 200

    out_resp = confined_client.post(
        "/internal/analyze",
        json={"project_id": "confined-outside", "workspace_path": str(outside_repo)},
    )
    out_body = _assert_error_envelope(out_resp, 403, "FORBIDDEN")
    assert str(tmp_path) not in str(out_body["detail"])

    trav_resp = confined_client.post(
        "/internal/analyze",
        json={"project_id": "confined-traversal", "workspace_path": str(allowed_root) + "/../outside"},
    )
    _assert_error_envelope(trav_resp, 403, "FORBIDDEN")

    missing_resp = confined_client.post(
        "/internal/analyze",
        json={"project_id": "confined-missing", "workspace_path": str(allowed_root / "missing-ws")},
    )
    _assert_error_envelope(missing_resp, 400, "BAD_REQUEST")

    # 4. Symlink escape attempts (real OS symlink when supported + mocked symlink guard verification)
    symlink_root = allowed_root / "escape_ws"
    symlink_supported = False
    try:
        symlink_root.symlink_to(outside_repo, target_is_directory=True)
        symlink_supported = True
    except (OSError, NotImplementedError):
        symlink_supported = False

    if symlink_supported:
        sym_ws_resp = confined_client.post(
            "/internal/analyze",
            json={"project_id": "symlink-ws", "workspace_path": str(symlink_root)},
        )
        _assert_error_envelope(sym_ws_resp, 403, "FORBIDDEN")

        escaped_file = allowed_repo / "escape_secret.py"
        escaped_file.symlink_to(outside_repo / "secret.py")
        nested_sym_resp = confined_client.post(
            "/internal/analyze",
            json={"project_id": "symlink-file", "workspace_path": str(allowed_repo)},
        )
        assert nested_sym_resp.status_code == 200
        node_ids = {n["id"] for n in nested_sym_resp.json()["nodes"]}
        assert "escape_secret.py" not in node_ids
    else:
        original_is_symlink = Path.is_symlink
        monkeypatch.setattr(
            Path,
            "is_symlink",
            lambda self: self == allowed_repo or original_is_symlink(self),
        )
        sym_ws_resp = confined_client.post(
            "/internal/analyze",
            json={"project_id": "symlink-ws-mocked", "workspace_path": str(allowed_repo)},
        )
        _assert_error_envelope(sym_ws_resp, 403, "FORBIDDEN")


def test_internal_analyze_pep420_namespace_packages_derives_depends_on_cycles_and_metrics() -> None:
    resp = client.post(
        "/internal/analyze",
        json={
            "project_id": "pep420-cycle",
            "project_name": "PEP 420 Cycle",
            "python_files": [
                {
                    "file_path": "src/services/alpha/a.py",
                    "content": (
                        "from services.beta import b\n\n"
                        "def ping(n: int) -> int:\n"
                        "    return b.pong(n) if n > 0 else 0\n"
                    ),
                },
                {
                    "file_path": "src/services/beta/b.py",
                    "content": (
                        "from ..alpha.a import ping\n\n"
                        "def pong(n: int) -> int:\n"
                        "    return ping(n - 1)\n"
                    ),
                },
            ],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert validate_graph_document(body["graph"]) == []

    # Derived depends_on edges, SCC cycle, metrics, and zero false EXTERNAL_IMPORT warnings
    depends_pairs = {
        (e["source"], e["target"]) for e in body["edges"] if e["kind"] == "depends_on"
    }
    assert depends_pairs == {
        ("src/services/alpha/a.py", "src/services/beta/b.py"),
        ("src/services/beta/b.py", "src/services/alpha/a.py"),
    }
    assert body["summary"]["cycle_count"] == 1
    assert body["cycles"][0]["members"] == [
        "src/services/alpha/a.py",
        "src/services/beta/b.py",
    ]
    by_id = {m["node_id"]: m for m in body["node_metrics"]}
    assert by_id["src/services/alpha/a.py"]["in_degree"] == 1
    assert by_id["src/services/alpha/a.py"]["out_degree"] == 1
    assert by_id["src/services/alpha/a.py"]["in_cycle"] is True
    assert not any(
        w.get("category") == "EXTERNAL_IMPORT" for w in body["diagnostics"]["warnings"]
    )
