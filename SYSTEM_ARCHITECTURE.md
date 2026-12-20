# CodeAtlas — System Architecture

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 5, 6, 7, 8, 9, 15)  
> **Architecture Pattern:** Three-Tier Modular Service Architecture (React SPA + Spring Boot Orchestrator/Java Parser + FastAPI Python Parser/Graph Engine + SQLite Persistence)

---

## 1. Architectural Overview

CodeAtlas separates user-facing orchestration and Java static analysis from Python static analysis and graph computation, connected via a strict, versioned **Shared JSON Graph Schema** over HTTP/REST (see also [`docs/architecture.md`](./docs/architecture.md) for sequence & ERD diagrams):

```mermaid
flowchart TB
    Browser["Browser UI (React 18 + TS + Cytoscape.js)<br/>Vite Build / Preview · Tailwind CSS"]
    Gateway["Spring Boot API Gateway (Java 25)<br/>ZipSecurityValidator · Project/Run Lifecycle<br/>JavaParser AST · Persistence & CSV/JSON Exports"]
    PyEngine["FastAPI Python Engine (127.0.0.1:8001)<br/>Python ast + PEP 420 · Graph Normalizer<br/>NetworkX SCC Cycles · Metrics · Reverse BFS"]
    SQLite[("SQLite Database (WAL + Foreign Keys)<br/>projects · analysis_runs · nodes · edges · metrics")]

    Browser -->|"REST JSON + Multipart ZIP (/api/**, /health)"| Gateway
    Gateway -->|"Internal HTTP + X-Internal-Token (/internal/*)"| PyEngine
    Gateway <-->|"JDBC / Prepared SQL"| SQLite
```

### Architectural Rationale & Trade-Offs
- **Why two backend services (Spring Boot + FastAPI)?**  
  JavaParser runs natively on the JVM, while Python's built-in `ast` module and `NetworkX` run natively in Python. Keeping each parser in its native ecosystem avoids fragile subprocess bridges or language-wrapper hacks while giving all 4 team members clear service boundaries.
- **Why keep orchestration in Spring Boot?**  
  Spring Boot acts as the single user-facing API gateway, owns ZIP upload security and temporary workspace lifecycle, executes Java parsing in-process, persists results to SQLite, and calls FastAPI for Python parsing and NetworkX graph computation. The frontend only communicates with Spring Boot.
- **Why synchronous-first with bounded timeouts (no heavy queues/Kubernetes)?**  
  Per the project guide (Section 6), starting with synchronous or lightweight run-tracked execution avoids unnecessary infrastructure complexity (no Kafka, RabbitMQ, microservices mesh, or Kubernetes). Long-running safety is handled via strict upload size/file limits and per-request HTTP timeouts.

---

## 2. Component Architectures

### 2.1 Frontend Architecture (`frontend/`)
- **Stack:** React 18+, TypeScript, Vite, Tailwind CSS, Cytoscape.js.
- **Core Modules:**
  - `api/`: Typed REST client wrapping `/api/projects`, `/graph`, `/metrics`, `/impact`, `/report`, and `/health`.
  - `features/upload/`: Drag-and-drop ZIP uploader, client-side extension/size pre-checks, analysis status/progress display, and error banner.
  - `features/graph/`: Cytoscape.js canvas wrapper with layout selector (`dagre`/`cose`/`breadthfirst` or built-in layouts), node/edge styling by `kind` and `language`, zoom/fit controls, and neighborhood focus mode.
  - `features/filters/`: Search bar, language filter (`java`, `python`, `all`), granularity toggle (`file` vs. `symbol`), node kind checkboxes, edge kind toggles (`imports`, `contains`, `inherits`, `implements`, `calls`, `depends_on`), and cycle-highlight mode.
  - `features/inspector/`: Side drawer displaying selected node metadata (`id`, `kind`, `language`, `file_path`, `start_line`–`end_line`), incoming/outgoing edge lists with evidence lines, and node-level metrics.
  - `features/cycles/`: Panel listing detected Strongly Connected Components (cycles), participating nodes, and concrete cycle paths with click-to-highlight on canvas.
  - `features/impact/`: Change-impact explorer where selecting a node and `maxHops` displays the **potential impact set** grouped by hop distance, with expandable evidence paths and disclaimer banner.
  - `features/reports/`: Export buttons triggering JSON/CSV report downloads and viewing project-wide summary cards.

### 2.2 Java Backend Architecture (`java-backend/`)
- **Stack:** Java 25, Spring Boot 3.5.16, Maven, JavaParser (`javaparser-symbol-solver-core` or `javaparser-core` scoped cleanly), SQLite JDBC (`sqlite-jdbc` + Spring Data JPA / JdbcTemplate), JUnit 5.
- **Layered Package Structure:**
  - `controller/`: REST controllers exposing `/api/projects/**` and `/health`.
  - `service/upload/`: `ZipSecurityValidator` & `WorkspaceManager` (isolated UUID temp directories, canonical path validation, max compressed/uncompressed/entry-count/file-size checks, immediate cleanup in `finally`).
  - `service/discovery/`: Walks extracted workspace, skips ignored directories (`.git`, `node_modules`, `target`, `build`, `__pycache__`, `.venv`), inventories `.java` and `.py` files.
  - `parser/java/`: `JavaSourceParser` using JavaParser to extract `package`, `file`, `class` (including `enum` & `record` declarations), `interface` (including `@interface` annotations), `method`, `imports` (including `import static`), `contains`, `inherits`, `implements`, and statically resolvable `calls` into the Shared Graph Schema DTOs.
  - `client/python/`: Typed REST client (`PythonAnalysisClient` via Spring `RestClient`) calling the Python FastAPI service with configured timeouts, optional `X-Internal-Token` authentication (`INTERNAL_API_TOKEN`), and structured error mapping.
  - `service/orchestration/`: Coordinates upload $\to$ discovery $\to$ Java parsing $\to$ Python parsing & graph analysis $\to$ SQLite persistence $\to$ workspace cleanup.
  - `repository/`: SQLite persistence layer for `projects`, `analysis_runs`, `nodes`, `edges`, and `metrics`.
  - `service/export/`: Generates downloadable JSON and CSV reports directly from persisted SQLite data.

### 2.3 Python Analysis Engine (`python-service/`)
- **Stack:** Python 3.11+ (verified 3.14.10), FastAPI, Pydantic v2, built-in `ast`, NetworkX, Uvicorn, pytest.
- **Module Structure:**
  - `app/api/`: FastAPI routers exposing public `GET /health` and token-protected internal routes (`/internal/analyze`, `/internal/metrics`, `/internal/cycles`, `/internal/impact`, `/internal/filter`, `/internal/report`). When `ENABLE_API_DOCS=false`, Swagger/ReDoc/OpenAPI routes are disabled; `ALLOW_WORKSPACE_PATH` defaults to `false` (and strictly confines paths to `ALLOWED_WORKSPACE_ROOT` when enabled).
  - `app/parsers/`: `python_ast_parser.py` — parses `.py` source files as pure text using `ast.parse` (never `exec`/`eval`/`import`), resolving traditional `__init__.py` packages as well as PEP 420 namespace packages (`src/` layouts and non-identifier wrapper directories), `file`, logical `module`, `class`, `function`/`method`, `imports` (absolute and relative), `contains`, `inherits`, and statically resolvable `calls`. Handles `SyntaxError` gracefully via `MALFORMED_FILE` warnings instead of crashing the project.
  - `app/graph/normalizer.py`: Validates and merges Java parser output + Python parser output against the Shared Graph Schema, deduplicates nodes by stable ID, and derives normalized `depends_on` edges between physical `file` nodes cleanly.
  - `app/graph/cycles.py`: Builds a `networkx.DiGraph` over a chosen dependency projection (default `depends_on`; ignores `contains`), runs `nx.strongly_connected_components`, identifies SCCs with $|V_{scc}| > 1$ or self-loops ($u \to u$), and extracts representative simple cycle paths via bounded BFS.
  - `app/graph/metrics.py`: Resolves canonical entity granularities per `edge_kind` (`depends_on` $\to$ `file`; `imports` $\to$ `file`/`package`/`class`/`interface`/`function`; `inherits`/`implements` $\to$ `class`/`interface`; `calls` $\to$ `function`/`method`) and computes node-level `in_degree`, `out_degree`, `total_degree`, `in_cycle`, `scc_id`, plus graph-level summary totals.
  - `app/graph/impact.py`: Builds the reverse directed graph $G^R$ over dependency edges (`depends_on`, `imports`, `inherits`, `implements`, `calls`) and executes bounded BFS from a selected node up to `max_hops` (bounded dynamically by `MAX_IMPACT_HOPS`), returning each reachable dependent with hop distance and shortest evidence path(s).

---

## 3. Shared Data Model (Integration Contract)

The canonical JSON schema lives in `shared/graph-schema/` and governs communication between JavaParser, Python AST, NetworkX, Spring Boot, and React.

### 3.1 Node Contract
```json
{
  "id": "src/service/UserService.java::UserService",
  "name": "UserService",
  "kind": "class",
  "language": "java",
  "file_path": "src/service/UserService.java",
  "start_line": 8,
  "end_line": 74,
  "metadata": {
    "package_or_module": "com.example.service",
    "visibility": "public"
  }
}
```
- **Allowed `kind` values:** `project`, `package`, `module`, `file`, `class`, `interface`, `function`, `method`
- **Allowed `language` values:** `java`, `python`, `system`
- **Stable ID Convention:**
  - File node: `<normalized_posix_file_path>` (e.g., `src/service/UserService.java`)
  - Package/Module node: `<language>::pkg::<qualified_name>` (e.g., `java::pkg::com.example.service`, `python::pkg::app.services`)
  - Class/Interface node: `<file_path>::<ClassName>` (or `<file_path>::<OuterClass>.<InnerClass>`)
  - Function/Method node: `<file_path>::<ClassName>.<methodName>(<arity>)` or `<file_path>::<funcName>`

### 3.2 Edge Contract
```json
{
  "source": "src/controller/UserController.java::UserController",
  "target": "src/service/UserService.java::UserService",
  "kind": "imports",
  "evidence_file": "src/controller/UserController.java",
  "evidence_line": 22,
  "confidence": "static"
}
```
- **Allowed `kind` values (explicitly typed, never collapsed into one generic bucket):**
  - `imports`: file/module/type imports another module or type.
  - `contains`: package/module/file contains a file/class/interface/function/method.
  - `inherits`: class extends superclass or interface extends interface.
  - `implements`: class implements interface.
  - `calls`: function or method invokes another function/method (where statically resolvable).
  - `depends_on`: normalized architectural dependency edge derived from `imports`, `inherits`, `implements`, and `calls` for high-level metrics, cycle detection, and impact analysis.
- **Allowed `confidence` values:** `static`, `inferred_local`, `unresolved_external`

---

## 4. Data Flow & Execution Sequence

```mermaid
sequenceDiagram
    actor U as User Browser
    participant FE as React SPA (dist / Vite)
    participant SB as Spring Boot (:8080)
    participant FA as FastAPI + NetworkX (127.0.0.1:8001)
    participant DB as SQLite DB

    U->>FE: Upload repository.zip
    FE->>SB: POST /api/projects (multipart/form-data)
    SB->>SB: ZipSecurityValidator -> Isolated UUID Workspace
    SB->>DB: Insert project & analysis_run (RUNNING)
    SB->>SB: JavaParser AST extraction (.java files)
    SB->>FA: POST /internal/analyze (X-Internal-Token, python_files, java_graph)
    FA->>FA: Python ast (data-only, PEP 420) + Normalizer + NetworkX SCC & Metrics
    FA-->>SB: Unified Graph, Cycles, Coupling Metrics & Diagnostics
    SB->>DB: Transactional save (nodes, edges, metrics) -> COMPLETED
    SB->>SB: Delete workspace in finally block
    SB-->>FE: 201 Created (project_id, run_id, summary_counts)
```

1. **Upload & Validation:** Client `POST /api/projects` with multipart `.zip` $\to$ Spring Boot validates archive headers, size, compression ratio, entry count, and Zip Slip safety before extracting into `<CODEATLAS_TEMP_DIR>/<run-uuid>/`.
2. **Discovery:** Spring Boot scans extracted directory for `.java` and `.py` files (skipping build/vendor folders) and creates `projects` + `analysis_runs` (`RUNNING`) rows in SQLite.
3. **Java Extraction:** Spring Boot runs `JavaSourceParser` across discovered `.java` files (`class`, `interface`, `enum`, `record`, `@interface`, `import static`), producing `java_nodes` and `java_edges` in memory.
4. **Python Extraction & Graph Analysis:** Spring Boot sends a single authenticated payload (`X-Internal-Token` when configured) to FastAPI `POST /internal/analyze` containing `project_id`, `run_id`, discovered Python files (relative path + UTF-8 source text), and `java_graph`.
5. **Normalization & NetworkX Analytics:** FastAPI runs `python_ast_parser`, merges Java + Python graphs, derives `depends_on` projections, computes SCC cycles and per-granularity coupling metrics (`INT-1`), and returns unified JSON.
6. **Persistence & Cleanup:** Spring Boot persists `nodes`, `edges`, and `metrics` into SQLite inside a transaction, updates `analysis_runs` (`COMPLETED` or `FAILED`), and deletes the temporary extracted workspace in a `finally` block.
7. **Interactive Exploration:** React queries `/api/projects/{id}/graph`, `/metrics?edgeKind=...`, `/impact?nodeId=...&maxHops=...`, and `/report?format=json|csv`.

---

## 5. Security, Privacy & Reliability Design

Per Section 15 of the project guide and OWASP File Upload recommendations:
1. **Never Execute Uploaded Code:** Uploaded `.java`, `.py`, `pom.xml`, `build.gradle`, `requirements.txt`, `setup.py` files are never executed, compiled via external build tools, or imported into Python's runtime.
2. **Zip Slip Prevention:** Every `ZipEntry` name is resolved against the target extraction directory using `Path.normalize()`, rejecting any entry whose canonical path escapes the isolated workspace root (`!targetPath.startsWith(workspaceRoot)`), plus rejecting symbolic links.
3. **Zip Bomb & Resource Exhaustion Controls:** Enforce configurable caps via `.env`:
   - Max compressed ZIP upload size (e.g., `25 MB`)
   - Max uncompressed extracted size (e.g., `100 MB`)
   - Max compression ratio threshold (e.g., `100:1`)
   - Max total entries in archive (e.g., `5,000`) and max single source file size (e.g., `2 MB`)
   - Processing timeouts on HTTP client calls and parser runs.
4. **Data Minimization & Cleanup:** Temporary extraction folders use server-generated UUIDs and are deleted immediately after analysis completes or fails. Error messages returned to the browser never leak local absolute host paths or raw stack traces.
5. **No Default External Data Transmission:** All parsing and graph analysis runs locally. No source code is sent to external third-party AI or cloud APIs.
6. **Internal Service Hardening (`SEC-1`):** Python FastAPI binds to loopback (`127.0.0.1:8001`), enforces `X-Internal-Token` on all `/internal/*` endpoints when `INTERNAL_API_TOKEN` is configured, keeps `ALLOW_WORKSPACE_PATH=false` by default (strictly confining paths under `ALLOWED_WORKSPACE_ROOT` when enabled), and disables `/docs`/`/redoc`/`/openapi.json` when `ENABLE_API_DOCS=false`.
