"""Deterministic unit tests for Phase 8B evaluation harness instrumentation."""

from __future__ import annotations

import json
import pathlib
import sys

EVAL_DIR = pathlib.Path(__file__).resolve().parent
if str(EVAL_DIR) not in sys.path:
    sys.path.insert(0, str(EVAL_DIR))

import run_evaluation  # noqa: E402


SAMPLE_GRAPH_EDGES = [
    {"source": "B.java", "target": "A.java", "kind": "depends_on"},
    {"source": "C.java", "target": "B.java", "kind": "depends_on"},
    {"source": "D.java", "target": "A.java", "kind": "depends_on"},
]


def _make_case(expected_impacted: list[str], expected_hops: dict[str, int], max_hops: int = 3) -> dict:
    return {
        "case_id": "test-impact-case",
        "source_dir": "sample-repositories/java-sample-mini",
        "target_node_id": "A.java",
        "max_hops": max_hops,
        "edge_kinds": ["depends_on"],
        "expected_impacted": expected_impacted,
        "expected_hops": expected_hops,
        "notes": "deterministic unit test fixture",
    }


def test_impact_direct_and_multihop_valid_evidence() -> None:
    case = _make_case(["B.java", "C.java"], {"B.java": 1, "C.java": 2}, max_hops=2)
    impact_res = {
        "target_node": {"id": "A.java"},
        "impacted_nodes": [
            {
                "node_id": "B.java",
                "hop_distance": 1,
                "impact_tier": "direct",
                "shortest_path": [
                    {"from": "B.java", "to": "A.java", "kinds": ["depends_on"]},
                ],
            },
            {
                "node_id": "C.java",
                "hop_distance": 2,
                "impact_tier": "indirect",
                "shortest_path": [
                    {"from": "C.java", "to": "B.java", "kinds": ["depends_on"]},
                    {"from": "B.java", "to": "A.java", "kinds": ["depends_on"]},
                ],
            },
        ],
    }

    res = run_evaluation.evaluate_impact_case_payload(impact_res, case, SAMPLE_GRAPH_EDGES)
    assert (res["tp"], res["fp"], res["fn"]) == (2, 0, 0)
    assert res["precision"] == 1.0
    assert res["recall"] == 1.0
    assert res["f1"] == 1.0
    assert (res["hop_matches"], res["hop_mismatches"]) == (2, 0)
    assert (res["tier_matches"], res["tier_mismatches"]) == (2, 0)
    assert (res["evidence_paths_valid"], res["evidence_paths_invalid"], res["evidence_paths_missing"]) == (2, 0, 0)
    assert res["validation_issues"] == []


def test_impact_detects_hop_and_tier_mismatches() -> None:
    case = _make_case(["B.java", "C.java"], {"B.java": 1, "C.java": 2}, max_hops=2)
    impact_res = {
        "impacted_nodes": [
            {
                "node_id": "B.java",
                "hop_distance": 2,  # wrong hop (expected 1)
                "impact_tier": "direct",
                "shortest_path": [
                    {"from": "B.java", "to": "A.java", "kinds": ["depends_on"]},
                ],
            },
            {
                "node_id": "C.java",
                "hop_distance": 2,
                "impact_tier": "direct",  # wrong tier (expected indirect)
                "shortest_path": [
                    {"from": "C.java", "to": "B.java", "kinds": ["depends_on"]},
                    {"from": "B.java", "to": "A.java", "kinds": ["depends_on"]},
                ],
            },
        ],
    }

    res = run_evaluation.evaluate_impact_case_payload(impact_res, case, SAMPLE_GRAPH_EDGES)
    assert (res["hop_matches"], res["hop_mismatches"]) == (1, 1)
    assert (res["tier_matches"], res["tier_mismatches"]) == (1, 1)
    assert (res["evidence_paths_valid"], res["evidence_paths_invalid"], res["evidence_paths_missing"]) == (2, 0, 0)


def test_impact_detects_nonexistent_edge_reversed_path_and_missing_evidence() -> None:
    case = _make_case(["B.java", "C.java", "D.java"], {"B.java": 1, "C.java": 2, "D.java": 1}, max_hops=2)
    impact_res = {
        "impacted_nodes": [
            {
                # Missing evidence path
                "node_id": "B.java",
                "hop_distance": 1,
                "impact_tier": "direct",
                "shortest_path": [],
            },
            {
                # Path references nonexistent edge C.java -> A.java directly
                "node_id": "C.java",
                "hop_distance": 2,
                "impact_tier": "indirect",
                "shortest_path": [
                    {"from": "C.java", "to": "A.java", "kinds": ["depends_on"]},
                    {"from": "A.java", "to": "A.java", "kinds": ["depends_on"]},
                ],
            },
            {
                # Reversed edge direction A.java -> D.java
                "node_id": "D.java",
                "hop_distance": 1,
                "impact_tier": "direct",
                "shortest_path": [
                    {"from": "A.java", "to": "D.java", "kinds": ["depends_on"]},
                ],
            },
        ],
    }

    res = run_evaluation.evaluate_impact_case_payload(impact_res, case, SAMPLE_GRAPH_EDGES)
    assert (res["evidence_paths_valid"], res["evidence_paths_invalid"], res["evidence_paths_missing"]) == (0, 2, 1)


def test_impact_retains_false_positives_and_false_negatives() -> None:
    case = _make_case(["B.java", "C.java"], {"B.java": 1, "C.java": 2}, max_hops=2)
    impact_res = {
        "impacted_nodes": [
            {
                "node_id": "B.java",
                "hop_distance": 1,
                "impact_tier": "direct",
                "evidence_steps": [
                    {"from": "B.java", "to": "A.java", "kinds": ["depends_on"]},
                ],
            },
            {
                # Extra false positive (e.g. conservative unused import)
                "node_id": "D.java",
                "hop_distance": 1,
                "impact_tier": "direct",
                "evidence_steps": [
                    {"from": "D.java", "to": "A.java", "kinds": ["depends_on"]},
                ],
            },
        ],
    }

    res = run_evaluation.evaluate_impact_case_payload(impact_res, case, SAMPLE_GRAPH_EDGES)
    assert (res["tp"], res["fp"], res["fn"]) == (1, 1, 1)
    assert res["fp_items"] == ["D.java"]
    assert res["fn_items"] == ["C.java"]
    assert res["precision"] == 0.5
    assert res["recall"] == 0.5
    assert res["f1"] == 0.5
    assert res["evidence_paths_valid"] == 1


def test_raw_trials_preservation_failure_handling_and_aggregates() -> None:
    meta = {
        "java_files": 10,
        "python_files": 10,
        "total_files": 20,
        "total_loc": 257,
        "zip_bytes": 6144,
        "uncompressed_bytes": 5800,
    }
    raw_trials = [
        {
            "dataset_id": "scale-small",
            "tier": "Small",
            "trial": 1,
            "file_count": 20,
            "node_count": 94,
            "edge_count": 144,
            "cycle_count": 2,
            "upload_ms": 200.0,
            "graph_ms": 10.0,
            "metrics_ms": 12.0,
            "cycles_ms": 60.0,
            "impact_ms": 50.0,
            "report_ms": 14.0,
            "jvm_peak_rss_mb": 190.0,
            "python_peak_rss_mb": 75.0,
            "status": "SUCCESS",
            "error": None,
            "stage_timings": {
                "measurement_method": "direct_structured_log_timing",
                "estimated_fields": [],
                "java_parse_ms": 30.0,
                "python_parse_ms": 18.0,
                "graph_build_ms": 12.0,
                "initial_metrics_ms": 6.0,
                "python_analyze_rpc_ms": 48.0,
                "persistence_ms": 40.0,
            },
        },
        {
            "dataset_id": "scale-small",
            "tier": "Small",
            "trial": 2,
            "file_count": 20,
            "node_count": None,
            "edge_count": None,
            "cycle_count": None,
            "upload_ms": 30001.0,
            "graph_ms": None,
            "metrics_ms": None,
            "cycles_ms": None,
            "impact_ms": None,
            "report_ms": None,
            "jvm_peak_rss_mb": None,
            "python_peak_rss_mb": None,
            "status": "FAILED",
            "error": "HTTP 504: PYTHON_SERVICE_TIMEOUT",
            "stage_timings": {
                "measurement_method": "direct_structured_log_timing",
                "estimated_fields": [],
                "java_parse_ms": None,
                "python_parse_ms": None,
                "graph_build_ms": None,
                "initial_metrics_ms": None,
                "python_analyze_rpc_ms": None,
                "persistence_ms": None,
            },
        },
        {
            "dataset_id": "scale-small",
            "tier": "Small",
            "trial": 3,
            "file_count": 20,
            "node_count": 94,
            "edge_count": 144,
            "cycle_count": 2,
            "upload_ms": 300.0,
            "graph_ms": 20.0,
            "metrics_ms": 16.0,
            "cycles_ms": 80.0,
            "impact_ms": 70.0,
            "report_ms": 18.0,
            "jvm_peak_rss_mb": 200.0,
            "python_peak_rss_mb": 78.0,
            "status": "SUCCESS",
            "error": None,
            "stage_timings": {
                "measurement_method": "direct_structured_log_timing",
                "estimated_fields": [],
                "java_parse_ms": 40.0,
                "python_parse_ms": 22.0,
                "graph_build_ms": 16.0,
                "initial_metrics_ms": 8.0,
                "python_analyze_rpc_ms": 58.0,
                "persistence_ms": 50.0,
            },
        },
    ]

    summary = run_evaluation.summarize_scaling_trials("Small", meta, raw_trials)
    serialized = json.loads(json.dumps(summary))

    assert serialized["trials"] == 3
    assert serialized["failures"] == 1
    assert serialized["failure_rate_pct"] == 33.33
    assert len(serialized["raw_trials"]) == 3
    assert serialized["raw_trials"][1]["status"] == "FAILED"
    assert "PYTHON_SERVICE_TIMEOUT" in serialized["raw_trials"][1]["error"]

    # Successful-only means/min/max (must NOT include failed 30001.0ms upload timeout in mean)
    assert serialized["upload_mean_ms"] == 250.0
    assert serialized["upload_min_ms"] == 200.0
    assert serialized["upload_max_ms"] == 300.0
    assert serialized["graph_mean_ms"] == 15.0
    assert serialized["report_mean_ms"] == 16.0
    assert serialized["stage_timings_ms"]["java_parse_ms"] == {"mean": 35.0, "min": 30.0, "max": 40.0}
    assert serialized["stage_timings_ms"]["python_parse_ms"] == {"mean": 20.0, "min": 18.0, "max": 22.0}
    assert serialized["stage_timings_ms"]["graph_build_ms"] == {"mean": 14.0, "min": 12.0, "max": 16.0}
    assert serialized["stage_timings_ms"]["persistence_ms"] == {"mean": 45.0, "min": 40.0, "max": 50.0}
    assert serialized["combined_peak_rss_mb"] == 278.0


def test_stage_timing_log_parsing_and_missing_fields_semantics() -> None:
    backend_log = (
        "2026-12-01T13:20:00Z INFO 1234 --- [main] com.codeatlas.service.ProjectService : "
        "Stage timings project_id=proj_abc123 run_id=run_001 java_parse_ms=42.50 python_analyze_rpc_ms=85.25 persistence_ms=19.75\n"
    )
    python_log = (
        "2026-12-01 13:20:00,100 INFO [codeatlas.python_service] "
        "Analyzed project_id=proj_abc123 run_id=run_001 nodes=40 edges=60 cycles=2 warnings=0 "
        "py_parse_ms=31.10 graph_build_ms=14.40 initial_metrics_ms=9.20\n"
    )

    parsed = run_evaluation.parse_stage_timings_from_log_text(backend_log, python_log, "proj_abc123")
    assert parsed["measurement_method"] == "direct_structured_log_timing"
    assert parsed["estimated_fields"] == []
    assert parsed["java_parse_ms"] == 42.5
    assert parsed["python_parse_ms"] == 31.1
    assert parsed["graph_build_ms"] == 14.4
    assert parsed["initial_metrics_ms"] == 9.2
    assert parsed["python_analyze_rpc_ms"] == 85.25
    assert parsed["persistence_ms"] == 19.75

    # Unmatched project must leave all stage timings as None (never inferred by subtraction)
    unmatched = run_evaluation.parse_stage_timings_from_log_text(backend_log, python_log, "proj_other")
    assert unmatched["java_parse_ms"] is None
    assert unmatched["python_parse_ms"] is None
    assert unmatched["graph_build_ms"] is None
    assert unmatched["persistence_ms"] is None


def test_parse_args_default_and_override_seed() -> None:
    default_args = run_evaluation.parse_args([])
    assert default_args.seed == 2026

    custom_args = run_evaluation.parse_args(["--seed", "9999"])
    assert custom_args.seed == 9999


def test_synthetic_generation_seed_reproducibility_and_divergence(tmp_path: pathlib.Path) -> None:
    dir_a = tmp_path / "run_a"
    dir_b = tmp_path / "run_b"
    dir_c = tmp_path / "run_c"

    run_evaluation.generate_synthetic_tier_repo(dir_a, 4, 4, seed=2026)
    run_evaluation.generate_synthetic_tier_repo(dir_b, 4, 4, seed=2026)
    run_evaluation.generate_synthetic_tier_repo(dir_c, 4, 4, seed=9999)

    manifest_a = run_evaluation.build_dataset_manifest(
        "scale-small",
        dir_a,
        origin="Project-owned synthetic scaling generator",
        license_name="Project-owned / Internal",
        purposes=["scalability-only"],
        primary_purpose="scalability-only",
        seed=2026,
    )
    manifest_b = run_evaluation.build_dataset_manifest(
        "scale-small",
        dir_b,
        origin="Project-owned synthetic scaling generator",
        license_name="Project-owned / Internal",
        purposes=["scalability-only"],
        primary_purpose="scalability-only",
        seed=2026,
    )
    manifest_c = run_evaluation.build_dataset_manifest(
        "scale-small",
        dir_c,
        origin="Project-owned synthetic scaling generator",
        license_name="Project-owned / Internal",
        purposes=["scalability-only"],
        primary_purpose="scalability-only",
        seed=9999,
    )

    assert manifest_a["file_count"] == 8
    assert manifest_c["file_count"] == 8
    assert manifest_a["manifest_sha256"] == manifest_b["manifest_sha256"]
    assert manifest_a["files"] == manifest_b["files"]
    assert manifest_a["seed"] == 2026
    assert manifest_a["manifest_sha256"] != manifest_c["manifest_sha256"]


def test_dataset_manifest_checksums_exclusions_and_mutation(tmp_path: pathlib.Path) -> None:
    import hashlib

    ds_dir = tmp_path / "mini_repo"
    (ds_dir / "src").mkdir(parents=True)
    py_file = ds_dir / "src" / "app.py"
    py_file.write_text("def greet():\n    return 'hi'\n", encoding="utf-8")
    java_file = ds_dir / "src" / "Main.java"
    java_file.write_text("public class Main {}\n", encoding="utf-8")

    # Ignored artifacts that must NOT participate in checksum or file_count
    (ds_dir / "__pycache__").mkdir()
    (ds_dir / "__pycache__" / "app.cpython-314.pyc").write_bytes(b"\x00\x01\x02")
    (ds_dir / "archive.zip").write_bytes(b"PK\x03\x04")
    (ds_dir / "scratch.tmp").write_text("temp", encoding="utf-8")
    (ds_dir / "results.json").write_text("{}", encoding="utf-8")
    (ds_dir / "results.csv").write_text("section,item_id\n", encoding="utf-8")

    manifest_1 = run_evaluation.build_dataset_manifest(
        "mini-repo",
        ds_dir,
        origin="Unit test fixture",
        license_name="Project-owned / Internal",
        purposes=["accuracy", "impact"],
        primary_purpose="accuracy",
    )

    assert manifest_1["dataset_id"] == "mini-repo"
    assert manifest_1["file_count"] == 2
    assert manifest_1["language"] == "java+python"
    assert manifest_1["origin"] == "Unit test fixture"
    assert manifest_1["license"] == "Project-owned / Internal"
    assert manifest_1["purpose"] == "accuracy"
    assert manifest_1["purposes"] == ["accuracy", "impact"]

    paths = [f["path"] for f in manifest_1["files"]]
    assert paths == ["src/Main.java", "src/app.py"]
    expected_py_sha = hashlib.sha256(py_file.read_bytes()).hexdigest()
    assert manifest_1["files"][1]["sha256"] == expected_py_sha

    # Modifying a tracked source file must deterministically change manifest_sha256
    py_file.write_text("def greet():\n    return 'hello'\n", encoding="utf-8")
    manifest_2 = run_evaluation.build_dataset_manifest(
        "mini-repo",
        ds_dir,
        origin="Unit test fixture",
        license_name="Project-owned / Internal",
        purposes=["accuracy", "impact"],
        primary_purpose="accuracy",
    )
    assert manifest_2["manifest_sha256"] != manifest_1["manifest_sha256"]


def test_committed_dataset_catalog_manifests_consistent() -> None:
    gt = json.loads(run_evaluation.GROUND_TRUTH_PATH.read_text(encoding="utf-8"))
    catalog = gt["dataset_catalog"]
    assert len(catalog) == 7

    manifests = run_evaluation.build_committed_dataset_manifests(catalog)
    by_id = {m["dataset_id"]: m for m in manifests}
    assert set(by_id.keys()) == set(catalog.keys())

    for ds_id, m in by_id.items():
        assert m["file_count"] > 0, ds_id
        assert len(m["manifest_sha256"]) == 64
        assert m["origin"].startswith("Project-owned")
        assert m["license"] == "Project-owned / Internal"
        assert m["purpose"] in {"accuracy", "cycle", "impact", "scalability-only"}
        assert "scalability-only" not in m["purposes"]


def test_host_metadata_unavailable_fallbacks(monkeypatch) -> None:
    def failing_run(*args, **kwargs):
        raise FileNotFoundError("command unavailable")

    monkeypatch.setattr(run_evaluation.subprocess, "run", failing_run)
    meta = run_evaluation.collect_host_metadata(pathlib.Path(sys.executable), None, seed=4242)

    assert meta["seed"] == 4242
    assert meta["harness_version"] == run_evaluation.HARNESS_VERSION
    assert meta["git_commit"] == "unavailable"
    assert meta["java_version"] == "unavailable"
    for key in (
        "os",
        "architecture",
        "cpu_logical_cores",
        "cpu_processor",
        "ram_total_gb",
        "python_version",
        "fastapi_version",
        "networkx_version",
    ):
        assert key in meta


def test_results_json_and_csv_provenance_backward_compatibility(tmp_path: pathlib.Path) -> None:
    import csv

    output = {
        "seed": 2026,
        "host_environment": {
            "timestamp_utc": "2026-12-01T13:30:00+00:00",
            "harness_version": run_evaluation.HARNESS_VERSION,
            "git_commit": "unavailable",
            "seed": 2026,
            "os": "Windows-11",
            "architecture": "AMD64",
            "cpu_logical_cores": 12,
            "cpu_processor": "x86_64",
            "ram_total_gb": 7.71,
            "java_version": 'java version "23"',
            "python_version": "3.14.10",
            "fastapi_version": "0.165.0",
            "networkx_version": "3.7",
        },
        "dataset_manifests": [
            {
                "dataset_id": "java-sample-mini",
                "source_dir": "sample-repositories/java-sample-mini",
                "language": "java",
                "file_count": 5,
                "origin": "Project-owned controlled fixture repository",
                "license": "Project-owned / Internal",
                "purpose": "accuracy",
                "purposes": ["accuracy", "cycle", "impact"],
                "manifest_sha256": "a" * 64,
                "files": [],
            },
            {
                "dataset_id": "scale-tier-1",
                "source_dir": "scaling/tier-1",
                "language": "java+python",
                "file_count": 20,
                "origin": "Deterministic synthetic polyglot scaling generator (seed=2026)",
                "license": "Project-owned / Internal",
                "purpose": "scalability-only",
                "purposes": ["scalability-only"],
                "manifest_sha256": "b" * 64,
                "seed": 2026,
                "files": [],
            },
        ],
        "analysis_success": {
            "benchmark_repos_attempted": 1,
            "benchmark_repos_succeeded": 1,
            "benchmark_success_rate_pct": 100.0,
            "scaling_trials_attempted": 3,
            "scaling_trials_succeeded": 3,
            "scaling_success_rate_pct": 100.0,
            "overall_runs_attempted": 4,
            "overall_runs_succeeded": 4,
            "overall_success_rate_pct": 100.0,
        },
        "repository_inventory": [
            {
                "dataset_id": "java-sample-mini",
                "group": "java",
                "source_dir": "sample-repositories/java-sample-mini",
                "status": "COMPLETED",
                "files": {"total_files": 5, "java_files": 5, "python_files": 0, "total_loc": 78, "zip_bytes": 1770},
                "analysis_ms": 120.0,
                "nodes": 26,
                "edges": 41,
                "internal_import_resolution_coverage_pct": 100.0,
                "external_imports": 0,
                "unresolved_imports": 0,
            }
        ],
        "extraction": {"summary_by_language_edge": []},
        "cycle_detection": {"aggregate": {"precision": 1.0, "recall": 1.0, "f1": 1.0, "tp": 1, "fp": 0, "fn": 0}},
        "change_impact": {
            "aggregate": {
                "precision": 1.0,
                "recall": 1.0,
                "f1": 1.0,
                "tp": 1,
                "fp": 0,
                "fn": 0,
                "hop_matches": 1,
                "hop_mismatches": 0,
                "tier_matches": 1,
                "tier_mismatches": 0,
                "evidence_paths_valid": 1,
                "evidence_paths_invalid": 0,
                "evidence_paths_missing": 0,
            }
        },
        "structural_metrics": {"pass_rate_pct": 100.0, "checks_passed": 5, "checks_total": 5},
        "exports": {"pass_rate_pct": 100.0, "passed_count": 1, "total_count": 1},
        "scaling": [],
    }

    encoded_json = json.dumps(output, indent=2)
    decoded_json = json.loads(encoded_json)
    assert decoded_json["seed"] == 2026
    assert len(decoded_json["dataset_manifests"]) == 2

    csv_path = tmp_path / "results.csv"
    run_evaluation.write_results_csv(output, csv_path)

    with csv_path.open("r", encoding="utf-8", newline="") as f:
        rows = list(csv.reader(f))

    assert rows[0] == ["section", "item_id", "metric", "value", "unit", "notes"]
    assert ["provenance", "run", "seed", "2026", "int", f"harness_version={run_evaluation.HARNESS_VERSION}"] in rows
    assert ["provenance", "run", "git_commit", "unavailable", "sha", "timestamp_utc=2026-12-01T13:30:00+00:00"] in rows
    assert any(r[0] == "provenance" and r[1] == "scale-tier-1" and r[2] == "manifest_sha256" and "purpose=scalability-only" in r[5] for r in rows)
    assert ["analysis_success", "overall", "success_rate", "100.0", "pct", "4/4"] in rows
