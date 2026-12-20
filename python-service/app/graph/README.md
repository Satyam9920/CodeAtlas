# CodeAtlas Graph Normalization & NetworkX Analysis Engine (Phase 3)

This module (`python-service/app/graph/`) normalizes cross-language parser outputs into one unified dependency graph conforming to [`../../shared/graph-schema/graph.v1.schema.json`](../../shared/graph-schema/graph.v1.schema.json) and executes deterministic **NetworkX** structural analysis.

---

## 1. Module Architecture

| Module | Responsibility |
| :--- | :--- |
| `normalizer.py` | `normalize_and_merge()` — validates incoming Java/Python graph documents, merges and deduplicates nodes/edges, detects conflicting node definitions (`GraphConflictError`), normalizes metadata, and derives file-level `depends_on` edges. |
| `cycles.py` | `build_dependency_digraph()`, `detect_cycles()` — builds a deduplicated `networkx.DiGraph` over dependency edges (excluding `contains`) and runs Tarjan's Strongly Connected Components (`nx.strongly_connected_components`) to detect multi-node cycles and self-loops with deterministic cycle paths. |
| `metrics.py` | `compute_metrics()` — computes `in_degree`, `out_degree`, `total_degree`, `direct_dependencies_count`, `direct_dependents_count`, `in_cycle`, `scc_id`, and repository-wide summary counts. |
| `impact.py` | `analyze_change_impact()` — builds the reverse dependency graph $G^R$ and runs bounded or unlimited BFS to produce a traceable **POTENTIAL IMPACT SET** with hop distances, shortest dependency paths, and line-level evidence steps. |
| `filters.py` | `filter_graph()` — pure, non-mutating filtering by language, node kind, edge kind, file path, search substring, and focus-node neighborhood depth. |

---

## 2. Graph Normalization & `depends_on` Rules

1. **Input Validation:** Every incoming document is validated with `shared/graph-schema/validator.py` (`GraphValidationError` raised on schema or referential errors).
2. **Unified Project Root:** Multiple parser outputs (e.g., JavaParser + Python AST) are re-homed onto a single `project::<project_id>` root node, preserving each node's `language` (`java`, `python`, `system`).
3. **Duplicate vs. Conflict Detection:**
   - Identical duplicate nodes are merged cleanly.
   - Duplicate nodes with differing core attributes (`name`, `kind`, `language`, `file_path`, `start_line`, `end_line`) raise `GraphConflictError` rather than silently overwriting data.
   - Duplicate edges are deduplicated on `(source, target, kind, evidence_file, evidence_line)`.
4. **Raw AST Preservation:** All raw edges (`contains`, `imports`, `inherits`, `implements`, `calls`) are preserved verbatim.
5. **Strict `depends_on` Derivation Rules:**
   - Only `imports`, `inherits`, `implements`, and `calls` contribute (`contains` never produces `depends_on`).
   - Edges with `confidence == "unresolved_external"` are excluded.
   - Both endpoints must map via `file_path` to existing distinct `file` nodes (`source_file != target_file`). Package-level wildcard imports (`file_path: null`) are **not** blindly expanded across files, and intra-file calls do not invent self-loop `depends_on` edges.
   - Primary evidence `(evidence_file, evidence_line)` is selected deterministically by priority `imports > inherits > implements > calls` (then lowest line number), with `derived_from` provenance recorded.

---

## 3. NetworkX Algorithms

### 3.1 Circular Dependency Detection (`cycles.py`)
- Uses `nx.strongly_connected_components(G)` on a chosen dependency projection (default `depends_on`; ignores `contains`).
- An SCC is flagged as a cycle iff `len(scc) > 1` or `G.has_edge(u, u)` (self-loop).
- Isolated nodes and ordinary acyclic chains are excluded.
- Cycle members are sorted lexicographically, and a deterministic closed `cycle_path` (`[start, ..., start]`) is extracted via BFS on the SCC subgraph.

### 3.2 Coupling Metrics (`metrics.py`)
- Computed on a deduplicated `nx.DiGraph` for a single explicit `edge_kind` (default `depends_on`) so parallel evidence lines between the same two entities are **not** double-counted.
- When `node_kinds` is omitted, `EDGE_KIND_DEFAULT_NODE_KINDS` (`metrics.py`) resolves the canonical entity granularity per edge kind:
  - `depends_on` $\to$ `("file",)`
  - `imports` $\to$ `("file", "package", "class", "interface", "function")`
  - `inherits` / `implements` $\to$ `("class", "interface")`
  - `calls` $\to$ `("function", "method")`
- `in_degree` = unique incoming dependencies (`direct_dependents_count`).
- `out_degree` = unique outgoing dependencies (`direct_dependencies_count`).
- `total_degree = in_degree + out_degree`.
- Includes the non-judgmental interpretation note: *"Metrics indicate structural review candidates, not proof of poor design."*

### 3.3 Change-Impact Traversal (`impact.py`)
- Reverses the directed dependency graph ($G^R = G.\text{reverse}()$) and runs deterministic sorted-neighbor BFS from `target_node_id`.
- Supports `max_hops=0`, bounded `max_hops >= 1` (enforced dynamically by `MAX_IMPACT_HOPS` in FastAPI's `/internal/impact` and `/internal/report` routes), or `max_hops=None` (unlimited).
- A `visited` set initialized with `{target_node_id}` guarantees termination on cyclic graphs and prevents duplicate impacted nodes.
- Results are explicitly labeled **`POTENTIAL IMPACT SET`** with a disclaimer noting static-analysis uncertainty.

### 3.4 Non-Mutating Filtering (`filters.py`)
- Returns a deep-copied derived graph filtered by `languages`, `node_kinds`, `edge_kinds`, `file_path`, `search`, and `focus_node_id` + `depth` without mutating the source graph.

---

## 4. Known Limitations

1. **No cross-language call inference:** Cross-process HTTP/IPC calls between Java and Python (e.g., Spring Boot calling FastAPI) are outside static AST scope; Java and Python nodes coexist cleanly in one unified graph without fabricated cross-language edges.
2. **File-level `depends_on` granularity:** `depends_on` aggregates intra-repo dependencies between physical `file` nodes; package wildcard imports (`java::pkg::*`) without file-level symbol resolution do not synthesize `depends_on` edges.
3. **Static uncertainty:** Change-impact paths represent potential static dependency reachability, not guaranteed runtime execution paths.

---

## 5. Running Tests

Execute all `python-service` tests from the project root (`C:\Users\satya\OneDrive\Desktop\CodeAtlas`) inside the isolated virtual environment:

```powershell
.\python-service\.venv\Scripts\python.exe -m pytest .\python-service\tests -v
```
