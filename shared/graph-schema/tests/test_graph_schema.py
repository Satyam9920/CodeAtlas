"""Automated schema and semantic validation tests for CodeAtlas graph.v1.schema.json."""

from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

from jsonschema import Draft202012Validator

SCHEMA_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = SCHEMA_DIR.parent.parent
FIXTURES_DIR = SCHEMA_DIR / "fixtures"
SAMPLE_REPOS_DIR = REPO_ROOT / "sample-repositories"

if str(SCHEMA_DIR) not in sys.path:
    sys.path.insert(0, str(SCHEMA_DIR))

from validator import load_schema, validate_graph_document  # noqa: E402


EXPECTED_GRAPH_FILES = [
    "java-sample-mini.expected-graph.json",
    "python-sample-mini.expected-graph.json",
    "mixed-polyglot-mini.expected-graph.json",
]

EXPECTED_ANALYSIS_FILES = [
    ("java-sample-mini.expected-graph.json", "java-sample-mini.expected-analysis.json"),
    ("python-sample-mini.expected-graph.json", "python-sample-mini.expected-analysis.json"),
    ("mixed-polyglot-mini.expected-graph.json", "mixed-polyglot-mini.expected-analysis.json"),
]


class TestGraphV1Schema(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.schema = load_schema()

    def _load_json(self, path: Path) -> dict:
        with path.open("r", encoding="utf-8") as handle:
            return json.load(handle)

    def test_schema_is_valid_draft_2020_12(self) -> None:
        Draft202012Validator.check_schema(self.schema)

    def test_all_expected_graph_fixtures_validate_cleanly(self) -> None:
        for filename in EXPECTED_GRAPH_FILES:
            with self.subTest(fixture=filename):
                doc = self._load_json(FIXTURES_DIR / filename)
                errors = validate_graph_document(doc, self.schema)
                self.assertEqual(errors, [], f"Validation errors in {filename}: {errors}")

    def test_expected_fixtures_match_actual_sample_repository_files_and_lines(self) -> None:
        for filename in EXPECTED_GRAPH_FILES:
            with self.subTest(fixture=filename):
                doc = self._load_json(FIXTURES_DIR / filename)
                repo_dir = SAMPLE_REPOS_DIR / doc["project_id"]
                self.assertTrue(repo_dir.is_dir(), f"Missing sample repository dir: {repo_dir}")

                line_counts: dict[str, int] = {}
                for node in doc["nodes"]:
                    rel_path = node.get("file_path")
                    if rel_path is None:
                        continue
                    target_file = repo_dir / rel_path
                    self.assertTrue(target_file.is_file(), f"Missing source file {target_file}")
                    if rel_path not in line_counts:
                        line_counts[rel_path] = len(target_file.read_text(encoding="utf-8").splitlines())
                    if node["end_line"] is not None:
                        self.assertLessEqual(
                            node["end_line"],
                            line_counts[rel_path],
                            f"Node {node['id']} end_line exceeds file length",
                        )

                for edge in doc["edges"]:
                    ev_file = edge.get("evidence_file")
                    ev_line = edge.get("evidence_line")
                    if ev_file is None:
                        continue
                    target_file = repo_dir / ev_file
                    self.assertTrue(target_file.is_file(), f"Missing evidence file {target_file}")
                    if ev_file not in line_counts:
                        line_counts[ev_file] = len(target_file.read_text(encoding="utf-8").splitlines())
                    if ev_line is not None:
                        self.assertLessEqual(
                            ev_line,
                            line_counts[ev_file],
                            f"Edge {edge['source']} -> {edge['target']} evidence_line exceeds file length",
                        )

    def test_expected_analysis_fixtures_reference_valid_nodes(self) -> None:
        for graph_file, analysis_file in EXPECTED_ANALYSIS_FILES:
            with self.subTest(analysis=analysis_file):
                graph_doc = self._load_json(FIXTURES_DIR / graph_file)
                analysis_doc = self._load_json(FIXTURES_DIR / analysis_file)
                node_ids = {node["id"] for node in graph_doc["nodes"]}

                self.assertEqual(graph_doc["project_id"], analysis_doc["project_id"])
                for cycle in analysis_doc["expected_cycles"]:
                    for member in cycle["members"]:
                        self.assertIn(member, node_ids)
                    for step in cycle["cycle_path"]:
                        self.assertIn(step, node_ids)
                    self.assertEqual(cycle["cycle_path"][0], cycle["cycle_path"][-1])

                for file_node_id in analysis_doc["expected_file_metrics"]:
                    self.assertIn(file_node_id, node_ids)

                for impact_case in analysis_doc["expected_change_impact_sets"]:
                    self.assertIn(impact_case["target_node_id"], node_ids)
                    for item in impact_case["potential_impact_set"]:
                        self.assertIn(item["node_id"], node_ids)
                        self.assertGreaterEqual(item["hop_distance"], 1)
                        self.assertEqual(item["path"][0], item["node_id"])
                        self.assertEqual(item["path"][-1], impact_case["target_node_id"])

    def test_rejects_missing_required_top_level_and_nested_fields(self) -> None:
        base = self._load_json(FIXTURES_DIR / "java-sample-mini.expected-graph.json")

        for field in ("schema_version", "project_id", "project_metadata", "nodes", "edges"):
            with self.subTest(missing_top_level=field):
                mutated = copy.deepcopy(base)
                del mutated[field]
                errors = validate_graph_document(mutated, self.schema)
                self.assertTrue(errors, f"Expected failure when missing '{field}'")

        with self.subTest(missing_node_id=True):
            mutated = copy.deepcopy(base)
            del mutated["nodes"][0]["id"]
            self.assertTrue(validate_graph_document(mutated, self.schema))

        with self.subTest(missing_edge_target=True):
            mutated = copy.deepcopy(base)
            del mutated["edges"][0]["target"]
            self.assertTrue(validate_graph_document(mutated, self.schema))

    def test_rejects_invalid_node_type(self) -> None:
        doc = self._load_json(FIXTURES_DIR / "java-sample-mini.expected-graph.json")
        doc["nodes"][5]["kind"] = "variable"
        errors = validate_graph_document(doc, self.schema)
        self.assertTrue(errors)

    def test_rejects_invalid_edge_type(self) -> None:
        doc = self._load_json(FIXTURES_DIR / "java-sample-mini.expected-graph.json")
        doc["edges"][0]["kind"] = "imports_or_uses"
        errors = validate_graph_document(doc, self.schema)
        self.assertTrue(errors)

    def test_rejects_invalid_source_and_target_references(self) -> None:
        base = self._load_json(FIXTURES_DIR / "python-sample-mini.expected-graph.json")

        with self.subTest(invalid_source=True):
            doc = copy.deepcopy(base)
            doc["edges"][0]["source"] = "nonexistent::source"
            errors = validate_graph_document(doc, self.schema)
            self.assertTrue(any("does not exist in nodes" in err for err in errors))

        with self.subTest(invalid_target=True):
            doc = copy.deepcopy(base)
            doc["edges"][0]["target"] = "nonexistent::target"
            errors = validate_graph_document(doc, self.schema)
            self.assertTrue(any("does not exist in nodes" in err for err in errors))

    def test_rejects_duplicate_node_identifiers(self) -> None:
        doc = self._load_json(FIXTURES_DIR / "python-sample-mini.expected-graph.json")
        duplicate_node = copy.deepcopy(doc["nodes"][1])
        doc["nodes"].append(duplicate_node)
        errors = validate_graph_document(doc, self.schema)
        self.assertTrue(any("duplicate node id" in err for err in errors))

    def test_rejects_missing_source_evidence_where_required(self) -> None:
        base = self._load_json(FIXTURES_DIR / "java-sample-mini.expected-graph.json")

        import_edge_idx = next(i for i, e in enumerate(base["edges"]) if e["kind"] == "imports")
        with self.subTest(missing_evidence_file_on_imports=True):
            doc = copy.deepcopy(base)
            doc["edges"][import_edge_idx]["evidence_file"] = None
            errors = validate_graph_document(doc, self.schema)
            self.assertTrue(errors)

        with self.subTest(missing_evidence_line_on_calls=True):
            call_edge_idx = next(i for i, e in enumerate(base["edges"]) if e["kind"] == "calls")
            doc = copy.deepcopy(base)
            doc["edges"][call_edge_idx]["evidence_line"] = None
            errors = validate_graph_document(doc, self.schema)
            self.assertTrue(errors)

        with self.subTest(missing_file_path_on_class_node=True):
            class_node_idx = next(i for i, n in enumerate(base["nodes"]) if n["kind"] == "class")
            doc = copy.deepcopy(base)
            doc["nodes"][class_node_idx]["file_path"] = None
            errors = validate_graph_document(doc, self.schema)
            self.assertTrue(errors)


if __name__ == "__main__":
    unittest.main()
