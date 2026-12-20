# CodeAtlas Shared Graph Schema (`v1.0.0`)

This directory defines the **canonical cross-language dependency graph contract** shared across all CodeAtlas components:
- **JavaParser Extractor** (`java-backend/`)
- **Python AST Extractor & NetworkX Graph Engine** (`python-service/`)
- **Spring Boot Orchestration & SQLite Persistence** (`java-backend/`)
- **React + Cytoscape.js Architecture UI** (`frontend/`)

Formal schema file: [`graph.v1.schema.json`](./graph.v1.schema.json)

---

## 1. Top-Level Schema Structure

Every graph payload conforming to `graph.v1.schema.json` (JSON Schema Draft 2020-12) is a strict JSON object (`additionalProperties: false`) with five required top-level properties:

| Field | Type | Description |
| :--- | :--- | :--- |
| `schema_version` | `string` (`^1\.\d+\.\d+$`) | Semantic version of the graph contract (`1.0.0`). |
| `project_id` | `string` | Stable identifier for the project or fixture (`^[a-zA-Z0-9][a-zA-Z0-9._-]*$`). |
| `project_metadata` | `object` | `{ name, languages: ["java" | "python"], source_type?, file_count?, created_at?, notes? }`. |
| `nodes` | `array<GraphNode>` | Non-empty list of code entities extracted from the repository. |
| `edges` | `array<GraphEdge>` | Directed typed relationships connecting `nodes`. |

---

## 2. Supported Node Types (`kind`)

| Node `kind` | Language Scope | Required Location Fields | Role in Hierarchy |
| :--- | :--- | :--- | :--- |
| `project` | `system` | `file_path`, `start_line`, `end_line` may be `null` | Root repository container |
| `package` | `java` / `python` | `file_path`, `start_line`, `end_line` optional (`null` for Java packages; `__init__.py` line 1 for Python packages) | Package namespace (`com.example.service` or `app`) |
| `module` | `python` | `file_path`, `start_line`, `end_line` **required** | Logical Python importable module namespace (`app.auth`) |
| `file` | `java` / `python` | `file_path`, `start_line`, `end_line` **required** | Physical source file (`.java` or `.py`) |
| `class` | `java` / `python` | `file_path`, `start_line`, `end_line` **required** | Class declaration |
| `interface` | `java` | `file_path`, `start_line`, `end_line` **required** | Java interface declaration |
| `function` | `python` | `file_path`, `start_line`, `end_line` **required** | Top-level (non-class) Python function |
| `method` | `java` / `python` | `file_path`, `start_line`, `end_line` **required** | Class/interface method or constructor |

### Path & Line Rules
- `file_path` must be a **normalized relative POSIX path** from repository root (forward slashes `/` only, no leading `/`, no `\`, no `..`).
- `start_line` and `end_line` are 1-based integers with `end_line >= start_line`.

---

## 3. Supported Edge Types (`kind`)

| Edge `kind` | Direction Semantics | Evidence Required? | Description |
| :--- | :--- | :---: | :--- |
| `contains` | Parent $\to$ Child | Recommended (`null` allowed only for `project -> package`) | Structural containment (`project -> package -> file -> ...`) |
| `imports` | File $\to$ Target type/module/file | **Yes** (`evidence_file`, `evidence_line`) | Explicit `import` or `from ... import ...` statement |
| `inherits` | Subclass/Sub-interface $\to$ Supertype | **Yes** (`evidence_file`, `evidence_line`) | Java `extends` or Python base class inheritance |
| `implements` | Class $\to$ Interface | **Yes** (`evidence_file`, `evidence_line`) | Java `implements` relationship |
| `calls` | Caller function/method $\to$ Callee | **Yes** (`evidence_file`, `evidence_line`) | Statically resolvable invocation within repository scope |
| `depends_on` | File $\to$ File (normalized projection) | Optional (populated from primary underlying edge) | Aggregated architectural dependency used for SCC cycles & impact |

Each edge also includes `confidence`:
- `static`: Directly resolved from explicit syntax/import declarations.
- `inferred_local`: Locally inferred within file/class scope (e.g., `self.describe()` resolved to base class method).
- `unresolved_external`: Reserved for external/ambiguous references when explicitly tracked.

---

## 4. Deterministic Node Identifier Conventions

All parsers **must** generate identical deterministic IDs for the same entity across repeated runs:

| Entity | Format | Example |
| :--- | :--- | :--- |
| **Project** | `project::<project_id>` | `project::java-sample-mini` |
| **Java Package** | `java::pkg::<dotted_package>` | `java::pkg::com.example.service` |
| **Python Package** | `python::pkg::<dotted_package>` | `python::pkg::app` |
| **Python Module** | `python::mod::<dotted_module>` | `python::mod::app.auth` |
| **Source File** | `<relative_posix_path>` | `src/main/java/com/example/service/OrderService.java` |
| **Class / Interface** | `<file_path>::<ClassName>` | `app/models.py::User` |
| **Java Method / Constructor** | `<file_path>::<ClassName>.<methodName>(<arity>)` | `src/main/java/com/example/service/OrderService.java::OrderService.createOrder(2)` |
| **Python Method** | `<file_path>::<ClassName>.<methodName>` | `app/models.py::User.display_name` |
| **Python Function** | `<file_path>::<funcName>` | `app/auth.py::authenticate` |

*Note on Java overloading:* Including parameter arity `(<arity>)` disambiguates overloaded Java methods cleanly without requiring full type-solver signatures in MVP.

---

## 5. Schema Versioning Policy

- `schema_version` follows `MAJOR.MINOR.PATCH` (`1.0.0`).
- **MAJOR (`1.x.y` $\to$ `2.0.0`)**: Breaking changes (renaming/removing required fields, changing ID format, removing node/edge kinds). Requires a new schema file (`graph.v2.schema.json`) and cross-stream sign-off.
- **MINOR (`1.0.0` $\to$ `1.1.0`)**: Backward-compatible additions (new optional `metadata` keys).
- **PATCH (`1.0.0` $\to$ `1.0.1`)**: Documentation clarifications or tighter description text without breaking existing valid payloads.

---

## 6. Parser Integration Responsibilities

### How JavaParser (`java-backend`) Uses This Schema
1. Normalize all discovered `.java` paths to relative POSIX paths (forward slashes).
2. Emit `package`, `file`, `class`, `interface`, and `method` nodes with exact 1-based `start_line` / `end_line` from JavaParser `Range`.
3. Emit `contains`, `imports`, `inherits`, `implements`, and intra-repo `calls` edges with `evidence_file` and `evidence_line`.
4. Do **not** fabricate external library nodes unless marked appropriately; focus on intra-repository symbols so `source` and `target` always resolve to existing `nodes[].id`.

### How Python `ast` & NetworkX (`python-service`) Use This Schema
1. Parse `.py` files purely from source text with `ast.parse()` (never `exec`, `eval`, or runtime import).
2. Emit `package` (`__init__.py` directories), `file`, `module`, `class`, `function`, and `method` nodes using `lineno` and `end_lineno`.
3. Resolve absolute and relative imports (`.` / `..`) against discovered repository roots to produce valid `imports` edges targeting intra-repo nodes.
4. Merge JavaParser's graph output with Python AST's graph output, validate referential integrity, and derive file-level `depends_on` edges (`source != target`) with `derived_from` provenance for NetworkX SCC cycle detection, coupling metrics, and reverse-BFS change-impact traversal.

---

## 7. Validation & Fixtures

Run the automated schema + semantic validation test suite anytime schema or fixtures change:

```bash
python -m unittest discover -s shared/graph-schema/tests -v
```

Reference fixtures live in [`fixtures/`](./fixtures/) and correspond directly to [`../sample-repositories/`](../../sample-repositories/).
