# CodeAtlas — Database Design

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 7, 8, 10)  
> **Database Engine:** SQLite (MVP local prototype; schema kept standard SQL-compatible for optional future PostgreSQL migration)

---

## 1. Persistence Strategy Decision

Section 10 of `CodeAtlas_Final_Year_Project_Guide (1).pdf` explicitly advises:
> *"For a first local prototype, storing a complete graph JSON per run in SQLite may be faster to implement than a fully normalized database. Choose one persistence approach and document it; do not build both unless required."*

**Chosen Approach: Normalized Relational Tables in SQLite** (`projects`, `analysis_runs`, `nodes`, `edges`, `metrics`).

### Why Normalized Tables?
1. **Filtered & Paginated Graph Queries:** `/api/projects/{id}/graph` requires filtering by `language`, `kind`, `search`, and `limit`/`offset` without loading multi-megabyte JSON blobs into JVM memory on every UI filter click.
2. **Direct SQL Indexing:** Indexing `(run_id, language, kind)` on `nodes` and `(run_id, kind, source_id, target_id)` on `edges` makes neighborhood expansion and CSV/JSON reporting fast and predictable.
3. **Clean Migration Path:** Standard relational tables map cleanly to PostgreSQL later if multi-user deployment is needed.
4. **Single Source of Truth:** All graph reads, metrics, and exports read from these 5 tables — no duplicate JSON blob column to fall out of sync.

---

## 2. Entity-Relationship Overview

```
projects (1) ────────< analysis_runs (N)
                              │
                              ├───< nodes (N)
                              ├───< edges (N)
                              └───< metrics (N)
```

- Deleting a project cascades cleanly to its runs, nodes, edges, and metrics.
- Each upload creates a `projects` row and an `analysis_runs` row; `run_id` scopes a complete immutable snapshot of `nodes`, `edges`, and `metrics`.

---

## 3. SQLite Table Definitions

### 3.1 `projects`
Stores high-level project metadata and current status.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | Server-generated ID (e.g., `proj_7f9c2a1b`) |
| `name` | `TEXT` | `NOT NULL` | Sanitized user-provided or archive-derived name |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |
| `language_summary` | `TEXT` | `NOT NULL` | JSON summary (`{"java_files":12,"python_files":8}`) |
| `status` | `TEXT` | `NOT NULL` | `PENDING`, `RUNNING`, `COMPLETED`, `FAILED` |

### 3.2 `analysis_runs`
Tracks each analysis execution attempt, duration, and any failure summary.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT` | `PRIMARY KEY` | Server-generated run ID (e.g., `run_3d8e104c`) |
| `project_id` | `TEXT` | `NOT NULL, FOREIGN KEY -> projects(id) ON DELETE CASCADE` | Owning project |
| `started_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |
| `finished_at` | `TEXT` | `NULL` | ISO-8601 UTC timestamp when completed/failed |
| `status` | `TEXT` | `NOT NULL` | `RUNNING`, `COMPLETED`, `FAILED` |
| `schema_version` | `TEXT` | `NOT NULL` | Shared graph schema version (e.g., `1.0.0`) |
| `error_summary` | `TEXT` | `NULL` | Sanitized diagnostic/error summary if failed |

### 3.3 `nodes`
Stores normalized code entities from JavaParser and Python AST.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Internal surrogate row key |
| `run_id` | `TEXT` | `NOT NULL, FOREIGN KEY -> analysis_runs(id) ON DELETE CASCADE` | Analysis run scope |
| `stable_key` | `TEXT` | `NOT NULL` | Canonical schema node ID (e.g., `src/service/UserService.java::UserService`) |
| `name` | `TEXT` | `NOT NULL` | Short symbol/file name (e.g., `UserService`) |
| `kind` | `TEXT` | `NOT NULL` | `project`, `package`, `module`, `file`, `class`, `interface`, `function`, `method` |
| `language` | `TEXT` | `NOT NULL` | `java`, `python`, `system` |
| `file_path` | `TEXT` | `NULL` | Normalized relative POSIX path within uploaded archive |
| `start_line` | `INTEGER` | `NULL` | 1-based start line number |
| `end_line` | `INTEGER` | `NULL` | 1-based end line number |
| `metadata_json` | `TEXT` | `NULL` | Optional JSON string for language-specific metadata |

- **Unique Constraint:** `UNIQUE(run_id, stable_key)`
- **Indexes:**
  - `idx_nodes_run_lang_kind ON nodes(run_id, language, kind)`
  - `idx_nodes_run_name ON nodes(run_id, name)`

### 3.4 `edges`
Stores typed relationships between normalized nodes with source evidence.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Internal surrogate row key |
| `run_id` | `TEXT` | `NOT NULL, FOREIGN KEY -> analysis_runs(id) ON DELETE CASCADE` | Analysis run scope |
| `source_id` | `TEXT` | `NOT NULL` | Source node `stable_key` |
| `target_id` | `TEXT` | `NOT NULL` | Target node `stable_key` |
| `kind` | `TEXT` | `NOT NULL` | `imports`, `contains`, `inherits`, `implements`, `calls`, `depends_on` |
| `evidence_file` | `TEXT` | `NULL` | Relative path where relationship was observed |
| `evidence_line` | `INTEGER` | `NULL` | 1-based line number of evidence |
| `confidence` | `TEXT` | `NOT NULL` | `static`, `inferred_local`, `unresolved_external` |
| `derived_from_json` | `TEXT` | `NULL` | JSON array of raw AST edge kinds backing derived `depends_on` edges |

- **Unique Constraint:** `UNIQUE(run_id, source_id, target_id, kind, evidence_file, evidence_line)` (aligned with `schema.sql`)
- **Indexes:**
  - `idx_edges_run_kind ON edges(run_id, kind)`
  - `idx_edges_run_source ON edges(run_id, source_id)`
  - `idx_edges_run_target ON edges(run_id, target_id)`

### 3.5 `metrics`
Stores repository-wide summaries, SCC cycle findings, and per-node structural metrics.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Internal surrogate row key |
| `run_id` | `TEXT` | `NOT NULL, FOREIGN KEY -> analysis_runs(id) ON DELETE CASCADE` | Analysis run scope |
| `metric_name` | `TEXT` | `NOT NULL` | e.g. `node_coupling`, `scc_cycle`, `repo_summary` |
| `subject_id` | `TEXT` | `NULL` | Node `stable_key` (for node metrics), `scc_id` (for cycles), or `PROJECT` |
| `value` | `REAL` | `NULL` | Primary numeric value (e.g., `in_degree`, cycle size, total node count) |
| `details_json` | `TEXT` | `NOT NULL` | Structured JSON payload (e.g., `{in_degree, out_degree, in_cycle, scc_id}` or cycle `members` & `sample_path`) |

- **Indexes:**
  - `idx_metrics_run_name ON metrics(run_id, metric_name)`
  - `idx_metrics_run_subject ON metrics(run_id, subject_id)`

---

## 4. SQLite Configuration Notes

- Enable foreign keys on every connection: `PRAGMA foreign_keys = ON;`
- Enable WAL journal mode for cleaner concurrent read/write behavior during local requests: `PRAGMA journal_mode = WAL;`
- Store database file inside a configurable path via `CODEATLAS_DB_PATH` (default `./data/codeatlas.db`, gitignored).
