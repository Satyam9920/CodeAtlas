"""Comprehensive pytest suite for CodeAtlas PythonSourceParser (Phase 2B)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

PYTHON_SERVICE_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = PYTHON_SERVICE_ROOT.parent
SCHEMA_DIR = REPO_ROOT / "shared" / "graph-schema"
FIXTURES_DIR = SCHEMA_DIR / "fixtures"
PYTHON_SAMPLE_MINI = REPO_ROOT / "sample-repositories" / "python-sample-mini"
MIXED_POLYGLOT_PY_DIR = REPO_ROOT / "sample-repositories" / "mixed-polyglot-mini"

if str(PYTHON_SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(PYTHON_SERVICE_ROOT))
if str(SCHEMA_DIR) not in sys.path:
    sys.path.insert(0, str(SCHEMA_DIR))

from app.parsers import DiagnosticCategory, PythonSourceParser  # noqa: E402
from validator import validate_graph_document  # noqa: E402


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
        edge["evidence_file"],
        edge["evidence_line"],
    )


def _has_edge(edges: list[dict], source: str, target: str, kind: str, line: int) -> bool:
    return any(
        e["source"] == source
        and e["target"] == target
        and e["kind"] == kind
        and e["evidence_line"] == line
        for e in edges
    )


def test_extracts_packages_modules_classes_functions_methods_and_locations() -> None:
    parser = PythonSourceParser()
    result = parser.parse_directory(PYTHON_SAMPLE_MINI, "python-sample-mini", "Python Sample Mini")
    graph = result.graph

    assert graph["schema_version"] == "1.0.0"
    assert graph["project_id"] == "python-sample-mini"
    assert result.parsed_file_count == 5
    assert result.failed_file_count == 0

    by_id = {n["id"]: n for n in graph["nodes"]}

    # Package & modules
    assert by_id["python::pkg::app"]["kind"] == "package"
    assert by_id["python::mod::app.models"]["kind"] == "module"
    assert by_id["python::mod::app.auth"]["kind"] == "module"
    assert by_id["python::mod::app.routes"]["kind"] == "module"

    # Classes
    assert by_id["app/models.py::BaseRecord"]["kind"] == "class"
    assert (by_id["app/models.py::BaseRecord"]["start_line"], by_id["app/models.py::BaseRecord"]["end_line"]) == (1, 6)
    assert by_id["app/models.py::User"]["kind"] == "class"
    assert (by_id["app/models.py::User"]["start_line"], by_id["app/models.py::User"]["end_line"]) == (9, 15)

    # Functions & methods
    assert by_id["app/models.py::User.display_name"]["kind"] == "method"
    assert (
        by_id["app/models.py::User.display_name"]["start_line"],
        by_id["app/models.py::User.display_name"]["end_line"],
    ) == (14, 15)
    assert by_id["app/auth.py::authenticate"]["kind"] == "function"
    assert (
        by_id["app/auth.py::authenticate"]["start_line"],
        by_id["app/auth.py::authenticate"]["end_line"],
    ) == (9, 12)


def test_extracts_absolute_relative_imports_inheritance_calls_and_cycle_edges() -> None:
    parser = PythonSourceParser()
    result = parser.parse_directory(PYTHON_SAMPLE_MINI, "python-sample-mini", "Python Sample Mini")
    edges = result.graph["edges"]

    # Absolute imports
    assert _has_edge(edges, "app/auth.py", "app/models.py::User", "imports", 1)
    assert _has_edge(edges, "app/auth.py", "app/audit.py::log_event", "imports", 2)
    assert _has_edge(edges, "app/audit.py", "app/auth.py::is_session_active", "imports", 1)

    # Relative import (from .auth import authenticate)
    assert _has_edge(edges, "app/routes.py", "app/auth.py::authenticate", "imports", 1)

    # Inheritance
    assert _has_edge(edges, "app/models.py::User", "app/models.py::BaseRecord", "inherits", 9)

    # Function & method calls
    assert _has_edge(edges, "app/models.py::User.display_name", "app/models.py::BaseRecord.describe", "calls", 15)
    assert _has_edge(edges, "app/auth.py::authenticate", "app/models.py::User.__init__", "calls", 10)
    assert _has_edge(edges, "app/auth.py::authenticate", "app/audit.py::log_event", "calls", 11)
    assert _has_edge(edges, "app/audit.py::log_event", "app/auth.py::is_session_active", "calls", 5)
    assert _has_edge(edges, "app/routes.py::handle_login", "app/auth.py::authenticate", "calls", 5)

    # Verify expected circular dependency edges & analysis references without NetworkX
    expected_analysis = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-analysis.json").read_text(encoding="utf-8")
    )
    cycle_members = set(expected_analysis["expected_cycles"][0]["members"])
    assert cycle_members == {"app/audit.py", "app/auth.py"}

    auth_imports_audit = any(
        e["kind"] == "imports" and e["source"] == "app/auth.py" and e["target"].startswith("app/audit.py")
        for e in edges
    )
    audit_imports_auth = any(
        e["kind"] == "imports" and e["source"] == "app/audit.py" and e["target"].startswith("app/auth.py")
        for e in edges
    )
    assert auth_imports_audit and audit_imports_auth

    # Verify expected impact target node exists and direct dependent app/auth.py imports app/models.py
    impact_case = expected_analysis["expected_change_impact_sets"][0]
    node_ids = {n["id"] for n in result.graph["nodes"]}
    assert impact_case["target_node_id"] in node_ids
    assert any(
        e["kind"] == "imports"
        and e["source"] == "app/auth.py"
        and e["target"].startswith(impact_case["target_node_id"])
        for e in edges
    )


def test_matches_expected_nodes_and_raw_edges_in_python_sample_mini_fixture(tmp_path: Path) -> None:
    parser = PythonSourceParser()
    result = parser.parse_directory(PYTHON_SAMPLE_MINI, "python-sample-mini", "Python Sample Mini")
    actual = result.graph

    expected = json.loads(
        (FIXTURES_DIR / "python-sample-mini.expected-graph.json").read_text(encoding="utf-8")
    )

    expected_nodes = {_node_sig(n) for n in expected["nodes"]}
    actual_nodes = {_node_sig(n) for n in actual["nodes"]}
    assert len(actual_nodes) == len(actual["nodes"]), "Duplicate node IDs found"
    assert actual_nodes == expected_nodes

    # Compare all raw AST edges (contains, imports, inherits, calls).
    # File-level 'depends_on' edges in expected-graph.json are derived in Phase 3.
    expected_raw_edges = {
        _edge_sig(e) for e in expected["edges"] if e["kind"] != "depends_on"
    }
    actual_edges = {_edge_sig(e) for e in actual["edges"]}
    assert len(actual_edges) == len(actual["edges"]), "Duplicate edges found"
    assert actual_edges == expected_raw_edges

    # Schema validation on serialized actual output
    out_file = tmp_path / "python-sample-mini.actual-graph.json"
    out_file.write_text(parser.to_json(actual), encoding="utf-8")
    loaded = json.loads(out_file.read_text(encoding="utf-8"))
    errors = validate_graph_document(loaded)
    assert errors == []


def test_handles_decorators_and_nested_relative_imports_consistently(tmp_path: Path) -> None:
    pkg = tmp_path / "pkg"
    sub = pkg / "sub"
    sub.mkdir(parents=True)
    (pkg / "__init__.py").write_text("", encoding="utf-8")
    (sub / "__init__.py").write_text("", encoding="utf-8")

    (pkg / "core.py").write_text(
        "class Base:\n"
        "    def ping(self) -> str:\n"
        "        return 'pong'\n",
        encoding="utf-8",
    )
    (sub / "service.py").write_text(
        "from ..core import Base\n"
        "\n"
        "def identity_decorator(fn):\n"
        "    return fn\n"
        "\n"
        "class Service(Base):\n"
        "    @staticmethod\n"
        "    def build() -> int:\n"
        "        return 1\n"
        "\n"
        "@identity_decorator\n"
        "def run_job() -> str:\n"
        "    svc = Service()\n"
        "    return svc.ping()\n",
        encoding="utf-8",
    )

    parser = PythonSourceParser()
    result = parser.parse_directory(tmp_path, "rel-decorator-test", "Rel Decorator Test")
    by_id = {n["id"]: n for n in result.graph["nodes"]}
    edges = result.graph["edges"]

    # Decorator consistency: start_line must be the def line (line 8 and line 12), NOT @ line (7 / 11)
    assert by_id["pkg/sub/service.py::Service.build"]["start_line"] == 8
    assert by_id["pkg/sub/service.py::run_job"]["start_line"] == 12

    # Parent relative import (..core) resolved accurately
    assert _has_edge(edges, "pkg/sub/service.py", "pkg/core.py::Base", "imports", 1)
    assert _has_edge(edges, "pkg/sub/service.py::Service", "pkg/core.py::Base", "inherits", 6)
    assert _has_edge(edges, "pkg/sub/service.py::run_job", "pkg/core.py::Base.ping", "calls", 14)
    assert validate_graph_document(result.graph) == []


def test_handles_malformed_python_file_without_crashing_valid_files(tmp_path: Path) -> None:
    (tmp_path / "valid_mod.py").write_text(
        "def ok() -> int:\n    return 42\n", encoding="utf-8"
    )
    (tmp_path / "broken_mod.py").write_text(
        "def broken(:\n    pass\n", encoding="utf-8"
    )

    parser = PythonSourceParser()
    result = parser.parse_directory(tmp_path, "malformed-py-test", "Malformed Python Test")

    assert result.parsed_file_count == 1
    assert result.failed_file_count == 1
    assert any(
        d.category == DiagnosticCategory.MALFORMED_FILE and d.file_path == "broken_mod.py"
        for d in result.diagnostics
    )
    assert any(n["id"] == "valid_mod.py::ok" for n in result.graph["nodes"])
    assert validate_graph_document(result.graph) == []


def test_distinguishes_resolved_external_and_unresolved_calls(tmp_path: Path) -> None:
    (tmp_path / "sample.py").write_text(
        "import os\n"
        "\n"
        "def helper() -> int:\n"
        "    return 1\n"
        "\n"
        "def runner(dynamic_obj) -> int:\n"
        "    val = len([1, 2])\n"
        "    cwd = os.getcwd()\n"
        "    dynamic_obj.unknown_method()\n"
        "    mystery_func()\n"
        "    return helper() + val\n",
        encoding="utf-8",
    )

    parser = PythonSourceParser()
    result = parser.parse_directory(tmp_path, "call-resolution-test", "Call Resolution Test")

    # Only intra-repo helper() call produces a 'calls' edge
    assert result.resolved_call_count == 1
    assert _has_edge(result.graph["edges"], "sample.py::runner", "sample.py::helper", "calls", 11)

    # Builtin len() and stdlib os.getcwd() are skipped as EXTERNAL, never fabricated
    assert result.unresolved_call_count == 2
    assert any(d.category == DiagnosticCategory.EXTERNAL_IMPORT for d in result.diagnostics)
    assert any(d.category == DiagnosticCategory.EXTERNAL_CALL for d in result.diagnostics)
    assert any(
        d.category == DiagnosticCategory.UNRESOLVED_CALL and "mystery_func" in d.message
        for d in result.diagnostics
    )
    assert validate_graph_document(result.graph) == []


def test_handles_missing_directories_and_missing_files_gracefully(tmp_path: Path) -> None:
    parser = PythonSourceParser()

    with pytest.raises(ValueError):
        parser.parse_directory(tmp_path / "does-not-exist", "missing-dir", "Missing Dir")

    missing_file = tmp_path / "ghost.py"
    result = parser.parse_files(tmp_path, [missing_file], "missing-file-test", "Missing File Test")
    assert result.parsed_file_count == 0
    assert any(d.category == DiagnosticCategory.MISSING_INPUT for d in result.diagnostics)
    assert len(result.graph["nodes"]) == 1  # project root only
    assert validate_graph_document(result.graph) == []


def test_mixed_polyglot_python_subtree_extracts_cleanly() -> None:
    parser = PythonSourceParser()
    result = parser.parse_directory(
        MIXED_POLYGLOT_PY_DIR, "mixed-polyglot-mini", "Mixed Polyglot Mini (Python)"
    )

    assert result.parsed_file_count == 4
    assert result.failed_file_count == 0
    assert validate_graph_document(result.graph) == []

    expected = json.loads(
        (FIXTURES_DIR / "mixed-polyglot-mini.expected-graph.json").read_text(encoding="utf-8")
    )
    expected_py_nodes = {_node_sig(n) for n in expected["nodes"] if n["language"] == "python"}
    actual_py_nodes = {_node_sig(n) for n in result.graph["nodes"] if n["language"] == "python"}
    assert actual_py_nodes == expected_py_nodes

    expected_py_raw_edges = {
        _edge_sig(e)
        for e in expected["edges"]
        if e["kind"] != "depends_on"
        and (
            e["source"].startswith("py-worker/")
            or e["source"].startswith("python::")
        )
    }
    actual_py_edges = {
        _edge_sig(e)
        for e in result.graph["edges"]
        if e["source"].startswith("py-worker/") or e["source"].startswith("python::")
    }
    assert actual_py_edges == expected_py_raw_edges


def test_resolves_pep420_namespace_packages_src_layout_relative_imports_and_wrapper_dirs(
    tmp_path: Path,
) -> None:
    repo = tmp_path / "my-repo" / "src"
    billing = repo / "services" / "billing"
    shared = repo / "services" / "shared"
    billing.mkdir(parents=True)
    shared.mkdir(parents=True)
    # Intentionally zero __init__.py files anywhere in my-repo/src/services/...

    (shared / "currency.py").write_text(
        "def round_cents(amount: int) -> int:\n"
        "    return amount\n",
        encoding="utf-8",
    )
    (billing / "tax.py").write_text(
        "from ..shared import currency\n"
        "\n"
        "def calc_tax(amount: int) -> int:\n"
        "    return currency.round_cents(amount)\n",
        encoding="utf-8",
    )
    (billing / "invoice.py").write_text(
        "from . import tax\n"
        "from services.shared.currency import round_cents\n"
        "\n"
        "def generate_invoice(total: int) -> int:\n"
        "    return round_cents(total) + tax.calc_tax(total)\n",
        encoding="utf-8",
    )
    (repo / "services" / "entry.py").write_text(
        "import importlib\n"
        "import requests\n"
        "import services.billing.invoice\n"
        "from services.billing import tax\n"
        "\n"
        "def run_billing() -> int:\n"
        "    importlib.import_module('services.billing.invoice')\n"
        "    return services.billing.invoice.generate_invoice(100) + tax.calc_tax(10)\n",
        encoding="utf-8",
    )

    parser = PythonSourceParser()
    result = parser.parse_directory(tmp_path, "pep420-test", "PEP 420 Test")
    assert result.parsed_file_count == 4
    assert result.failed_file_count == 0
    assert validate_graph_document(result.graph) == []

    by_id = {n["id"]: n for n in result.graph["nodes"]}
    edges = result.graph["edges"]

    # Non-identifier wrapper 'my-repo' and un-packaged 'src' must NOT become package nodes
    assert "python::pkg::my-repo" not in by_id
    assert "python::pkg::src" not in by_id

    # Namespace packages exist cleanly without fake __init__.py file coordinates
    assert by_id["python::pkg::services"]["kind"] == "package"
    assert by_id["python::pkg::services"]["file_path"] is None
    assert by_id["python::pkg::services"]["metadata"] == {"namespace_package": True}
    assert by_id["python::pkg::services.billing"]["file_path"] is None
    assert by_id["python::mod::services.billing.invoice"]["kind"] == "module"

    # Relative & absolute namespace imports resolve cleanly
    assert _has_edge(
        edges,
        "my-repo/src/services/billing/tax.py",
        "my-repo/src/services/shared/currency.py",
        "imports",
        1,
    )
    assert _has_edge(
        edges,
        "my-repo/src/services/billing/invoice.py",
        "my-repo/src/services/billing/tax.py",
        "imports",
        1,
    )
    assert _has_edge(
        edges,
        "my-repo/src/services/billing/invoice.py",
        "my-repo/src/services/shared/currency.py::round_cents",
        "imports",
        2,
    )
    assert _has_edge(
        edges,
        "my-repo/src/services/entry.py",
        "my-repo/src/services/billing/invoice.py",
        "imports",
        3,
    )
    assert _has_edge(
        edges,
        "my-repo/src/services/entry.py",
        "my-repo/src/services/billing/tax.py",
        "imports",
        4,
    )

    # Multi-segment dotted module call and relative module calls resolve accurately
    assert _has_edge(
        edges,
        "my-repo/src/services/entry.py::run_billing",
        "my-repo/src/services/billing/invoice.py::generate_invoice",
        "calls",
        8,
    )
    assert _has_edge(
        edges,
        "my-repo/src/services/entry.py::run_billing",
        "my-repo/src/services/billing/tax.py::calc_tax",
        "calls",
        8,
    )
    assert _has_edge(
        edges,
        "my-repo/src/services/billing/tax.py::calc_tax",
        "my-repo/src/services/shared/currency.py::round_cents",
        "calls",
        4,
    )

    # Genuine external/third-party imports stay EXTERNAL_IMPORT, never intra-repo false positives
    external_msgs = [
        d.message for d in result.diagnostics if d.category == DiagnosticCategory.EXTERNAL_IMPORT
    ]
    assert len(external_msgs) == 2
    assert any("importlib" in msg for msg in external_msgs)
    assert any("requests" in msg for msg in external_msgs)


def test_simple_and_nested_namespace_packages_alongside_regular_packages(tmp_path: Path) -> None:
    # Simple namespace package (no __init__.py)
    ns_simple = tmp_path / "acme"
    # Nested namespace package (no __init__.py at any level)
    ns_nested = tmp_path / "org" / "platform" / "core"
    # Regular package regression (__init__.py present)
    reg_pkg = tmp_path / "classic"
    # Arbitrary non-Python folder and non-identifier folder must not invent valid packages
    docs_dir = tmp_path / "docs"
    tool_dir = tmp_path / "cli-tools"

    ns_simple.mkdir(parents=True)
    ns_nested.mkdir(parents=True)
    reg_pkg.mkdir(parents=True)
    docs_dir.mkdir(parents=True)
    tool_dir.mkdir(parents=True)

    (docs_dir / "README.md").write_text("# ignored\n", encoding="utf-8")
    (tool_dir / "helper.py").write_text("def noop() -> int:\n    return 0\n", encoding="utf-8")
    (reg_pkg / "__init__.py").write_text("", encoding="utf-8")
    (reg_pkg / "config.py").write_text("def get_env() -> str:\n    return 'prod'\n", encoding="utf-8")
    (ns_simple / "calc.py").write_text("def add_fee(v: int) -> int:\n    return v + 5\n", encoding="utf-8")
    (ns_nested / "tokens.py").write_text(
        "from acme.calc import add_fee\n"
        "from classic.config import get_env\n"
        "\n"
        "def issue(v: int) -> int:\n"
        "    get_env()\n"
        "    return add_fee(v)\n",
        encoding="utf-8",
    )

    result = PythonSourceParser().parse_directory(tmp_path, "ns-mixed-test", "NS Mixed Test")
    assert validate_graph_document(result.graph) == []
    by_id = {n["id"]: n for n in result.graph["nodes"]}
    edges = result.graph["edges"]

    assert by_id["python::pkg::acme"]["metadata"] == {"namespace_package": True}
    assert by_id["python::pkg::acme"]["file_path"] is None
    assert by_id["python::pkg::org.platform.core"]["metadata"] == {"namespace_package": True}
    assert by_id["python::pkg::classic"]["file_path"] == "classic/__init__.py"
    assert "metadata" not in by_id["python::pkg::classic"]
    assert "python::pkg::docs" not in by_id
    assert "python::pkg::cli-tools" not in by_id

    assert _has_edge(edges, "org/platform/core/tokens.py", "acme/calc.py::add_fee", "imports", 1)
    assert _has_edge(edges, "org/platform/core/tokens.py", "classic/config.py::get_env", "imports", 2)
    assert _has_edge(edges, "org/platform/core/tokens.py::issue", "acme/calc.py::add_fee", "calls", 6)
    assert _has_edge(edges, "org/platform/core/tokens.py::issue", "classic/config.py::get_env", "calls", 5)


def test_multiple_source_roots_unresolved_and_ambiguous_namespace_candidates(tmp_path: Path) -> None:
    root_a = tmp_path / "plugin_alpha"
    root_b = tmp_path / "plugin_beta"
    root_a_ns = root_a / "acme"
    root_b_ns = root_b / "acme"
    root_a_ns.mkdir(parents=True)
    root_b_ns.mkdir(parents=True)

    # Disjoint modules contributed across two configured source roots to one namespace package 'acme'
    (root_a_ns / "alpha.py").write_text(
        "from acme.beta import compute_beta\n"
        "from acme import missing_submodule\n"
        "from acme.shared import get_tag\n"
        "from ...outside import secret\n"
        "\n"
        "def run_alpha(x: int) -> int:\n"
        "    return compute_beta(x)\n",
        encoding="utf-8",
    )
    (root_b_ns / "beta.py").write_text(
        "def compute_beta(x: int) -> int:\n    return x * 2\n",
        encoding="utf-8",
    )
    # Colliding duplicate module 'acme.shared' across both source roots (ambiguous candidate)
    (root_a_ns / "shared.py").write_text("def get_tag() -> str:\n    return 'a'\n", encoding="utf-8")
    (root_b_ns / "shared.py").write_text("def get_tag() -> str:\n    return 'b'\n", encoding="utf-8")

    parser = PythonSourceParser()
    result = parser.parse_directory(
        tmp_path,
        "multi-root-pep420",
        "Multi Root PEP 420",
        source_roots=[root_a, root_b],
    )
    assert validate_graph_document(result.graph) == []

    by_id = {n["id"]: n for n in result.graph["nodes"]}
    edges = result.graph["edges"]

    # Source roots themselves do not become package nodes; shared namespace package owns disjoint modules
    assert "python::pkg::plugin_alpha" not in by_id
    assert "python::pkg::plugin_beta" not in by_id
    assert by_id["python::pkg::acme"]["metadata"] == {"namespace_package": True}
    assert _has_edge(
        edges, "plugin_alpha/acme/alpha.py", "plugin_beta/acme/beta.py::compute_beta", "imports", 1
    )
    assert _has_edge(
        edges, "plugin_alpha/acme/alpha.py::run_alpha", "plugin_beta/acme/beta.py::compute_beta", "calls", 7
    )

    # Unresolved submodule and escaping relative import remain UNRESOLVED_IMPORT with no fabricated edges
    unresolved_msgs = [
        d.message for d in result.diagnostics if d.category == DiagnosticCategory.UNRESOLVED_IMPORT
    ]
    assert any("missing_submodule" in msg for msg in unresolved_msgs)
    assert any("Relative import escapes package root" in msg for msg in unresolved_msgs)
    assert not any("missing_submodule" in e["target"] for e in edges)

    # Ambiguous acme.shared must not arbitrarily link to either shared.py and must log ambiguity
    assert any("Ambiguous import 'acme.shared'" in msg for msg in unresolved_msgs)
    assert not any(
        e["kind"] == "imports" and e["target"].endswith("shared.py::get_tag") for e in edges
    )

    # Project-manifest sub-roots (pyproject.toml without __init__.py) are also treated as source roots cleanly
    manifest_ws = tmp_path / "manifest_ws"
    manifest_repo = manifest_ws / "manifest_pkg_root"
    (manifest_repo / "pyproject.toml").parent.mkdir(parents=True, exist_ok=True)
    (manifest_repo / "pyproject.toml").write_text("[project]\nname='x'\n", encoding="utf-8")
    (manifest_repo / "ns_only").mkdir()
    (manifest_repo / "ns_only" / "mod.py").write_text("VALUE = 1\n", encoding="utf-8")
    manifest_res = parser.parse_directory(manifest_ws, "manifest-root", "Manifest Root")
    manifest_ids = {n["id"] for n in manifest_res.graph["nodes"]}
    assert "python::pkg::manifest_pkg_root" not in manifest_ids
    assert "python::pkg::ns_only" in manifest_ids
