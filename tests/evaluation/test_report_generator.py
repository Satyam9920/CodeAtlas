import json
import pathlib
import sys
import xml.etree.ElementTree as ET


EVAL_DIR = pathlib.Path(__file__).resolve().parent
if str(EVAL_DIR) not in sys.path:
    sys.path.insert(0, str(EVAL_DIR))

import generate_report  # noqa: E402


def test_generate_report_from_actual_results_and_repeatability(tmp_path: pathlib.Path) -> None:
    actual_json = EVAL_DIR / "results.json"
    assert actual_json.exists()

    out1_md = tmp_path / "run1" / "evaluation-results.md"
    out1_charts = tmp_path / "run1" / "generated"
    out2_md = tmp_path / "run2" / "evaluation-results.md"
    out2_charts = tmp_path / "run2" / "generated"

    written1 = generate_report.generate_report_and_charts(actual_json, out1_md, out1_charts)
    written2 = generate_report.generate_report_and_charts(actual_json, out2_md, out2_charts)

    assert set(written1.keys()) == {
        "extraction_accuracy",
        "impact_accuracy",
        "cycle_detection",
        "runtime_scaling",
        "memory_scaling",
        "stage_timings",
        "markdown",
    }

    # Verify XML/SVG validity and repeatable byte-for-byte output
    for key, p1 in written1.items():
        p2 = written2[key]
        text1 = p1.read_text(encoding="utf-8")
        text2 = p2.read_text(encoding="utf-8")
        assert text1 == text2
        if key != "markdown":
            root = ET.fromstring(text1)
            assert root.tag.endswith("svg")

    md = out1_md.read_text(encoding="utf-8")
    assert "Seed:** `2026`" in md
    assert "scalability-only" in md
    assert "dcf47fdc2ae834aa" in md
    assert "Human Usability Evaluation" in md
    assert "PENDING" in md


def test_generate_report_preserves_none_as_na_and_reports_failed_trials(tmp_path: pathlib.Path) -> None:
    sample = {
        "seed": 9999,
        "host_environment": {
            "timestamp_utc": "2026-12-01T00:00:00+00:00",
            "harness_version": "1.2.0",
            "git_commit": "unavailable",
            "seed": 9999,
            "os": "Windows-11",
            "architecture": "AMD64",
            "cpu_logical_cores": 8,
            "cpu_processor": "x86_64",
            "ram_total_gb": 16.0,
            "java_version": "unavailable",
            "python_version": "3.14.10",
            "fastapi_version": "0.165.0",
            "networkx_version": "3.7",
            "python_service_timeout_ms": 30000,
        },
        "dataset_manifests": [
            {
                "dataset_id": "scale-small",
                "source_dir": "scaling/small",
                "language": "java+python",
                "file_count": 20,
                "origin": "Synthetic",
                "license": "Project-owned / Internal",
                "purpose": "scalability-only",
                "purposes": ["scalability-only"],
                "manifest_sha256": "c" * 64,
            }
        ],
        "analysis_success": {
            "benchmark_repos_attempted": 1,
            "benchmark_repos_succeeded": 0,
            "benchmark_success_rate_pct": 0.0,
            "scaling_trials_attempted": 2,
            "scaling_trials_succeeded": 1,
            "scaling_success_rate_pct": 50.0,
            "overall_runs_attempted": 3,
            "overall_runs_succeeded": 1,
            "overall_success_rate_pct": 33.33,
        },
        "repository_inventory": [
            {
                "dataset_id": "broken-bench",
                "status": "FAILED",
                "purpose": "accuracy",
                "files": {"total_files": 4, "java_files": 4, "python_files": 0, "total_loc": 40},
                "analysis_ms": None,
                "stage_timings": {
                    "java_parse_ms": None,
                    "python_parse_ms": None,
                    "graph_build_ms": None,
                    "initial_metrics_ms": None,
                    "python_analyze_rpc_ms": None,
                    "persistence_ms": None,
                },
                "nodes": 0,
                "edges": 0,
                "warnings_by_code": {},
                "internal_import_resolution_coverage_pct": 0.0,
            }
        ],
        "extraction": {"summary_by_language_edge": [], "per_dataset": []},
        "cycle_detection": {"cases": [], "aggregate": {"tp": 0, "fp": 0, "fn": 0, "precision": 1.0, "recall": 1.0, "f1": 1.0}},
        "change_impact": {"cases": [], "aggregate": {"tp": 0, "fp": 0, "fn": 0, "precision": 1.0, "recall": 1.0, "f1": 1.0}},
        "structural_metrics": {"checks_passed": 0, "checks_total": 0, "pass_rate_pct": 0.0, "aggregate_by_edge_kind": {}},
        "exports": {"passed_count": 0, "total_count": 0, "pass_rate_pct": 0.0, "cases": []},
        "scaling": [
            {
                "tier": "Small",
                "total_files": 20,
                "java_files": 10,
                "python_files": 10,
                "total_loc": 250,
                "nodes": 94,
                "edges": 144,
                "cycles": 2,
                "trials": 2,
                "failures": 1,
                "upload_mean_ms": 300.0,
                "upload_min_ms": 300.0,
                "upload_max_ms": 300.0,
                "graph_mean_ms": None,
                "metrics_mean_ms": 10.0,
                "cycles_mean_ms": 50.0,
                "impact_mean_ms": 40.0,
                "report_mean_ms": 12.0,
                "stage_timings_ms": {
                    "java_parse_ms": {"mean": None, "min": None, "max": None},
                    "python_parse_ms": {"mean": 60.0, "min": 60.0, "max": 60.0},
                    "graph_build_ms": {"mean": 90.0, "min": 90.0, "max": 90.0},
                    "initial_metrics_ms": {"mean": 0.3, "min": 0.3, "max": 0.3},
                    "python_analyze_rpc_ms": {"mean": 170.0, "min": 170.0, "max": 170.0},
                    "persistence_ms": {"mean": 5.0, "min": 5.0, "max": 5.0},
                },
                "java_peak_rss_mb": 190.0,
                "python_peak_rss_mb": 75.0,
                "combined_peak_rss_mb": 265.0,
                "timeout_headroom_pct": 99.0,
            }
        ],
        "raw_trials": [
            {
                "dataset_id": "scale-small",
                "tier": "Small",
                "trial": 1,
                "status": "FAILED",
                "error": "HTTP 504: PYTHON_SERVICE_TIMEOUT",
                "upload_ms": 30001.0,
                "graph_ms": None,
                "cycles_ms": None,
                "impact_ms": None,
                "jvm_peak_rss_mb": None,
                "python_peak_rss_mb": None,
                "stage_timings": {},
            }
        ],
        "usability": {"status": "Pending live participant session"},
    }

    in_json = tmp_path / "fixture.json"
    in_json.write_text(json.dumps(sample), encoding="utf-8")
    out_md = tmp_path / "report.md"
    charts_dir = tmp_path / "charts"

    written = generate_report.generate_report_and_charts(in_json, out_md, charts_dir)
    md = written["markdown"].read_text(encoding="utf-8")

    assert "`broken-bench`: status=`FAILED`" in md
    assert "`scale-small` trial `1`: error=`HTTP 504: PYTHON_SERVICE_TIMEOUT`" in md
    assert "`N/A`" in md
    # Failed trial must appear in raw trial table with N/A for unmeasured RSS/stage timings
    assert "`N/A` / `N/A` / `N/A`" in md
