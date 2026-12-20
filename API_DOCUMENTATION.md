# CodeAtlas — API Documentation & Service Contracts

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 8, 10, 15)  
> **API Style:** REST over HTTP/HTTPS with JSON payloads (plus `multipart/form-data` for ZIP upload and `text/csv` for CSV report export)

---

## 1. Public API (Spring Boot Gateway: `/api/...` & `/health`)

The React frontend communicates exclusively with the Spring Boot backend (`http://localhost:8080` in local dev).

### 1.1 `GET /health`
Health check endpoint for local startup checks and service integration.
- **Response `200 OK`:**
```json
{
  "status": "UP",
  "service": "codeatlas-java-backend",
  "database": "UP",
  "python_service": "UP",
  "timestamp": "2026-11-29T16:15:00Z"
}
```

### 1.2 `POST /api/projects`
Upload a repository `.zip` archive, validate it safely, execute Java + Python parsing and NetworkX analysis, and persist results.
- **Content-Type:** `multipart/form-data`
- **Form Fields:**
  - `file` (required): `.zip` archive containing Java and/or Python source files.
  - `projectName` (optional): Display name (defaults to sanitized filename without `.zip`).
- **Validation Rules:**
  - Non-empty file, `.zip` extension + ZIP magic bytes (`PK\x03\x04`).
  - Compressed size $\le$ `MAX_UPLOAD_SIZE_MB` (default `25 MB`).
  - Uncompressed total $\le$ `MAX_UNCOMPRESSED_SIZE_MB` (default `100 MB`), entry count $\le$ `MAX_ZIP_ENTRIES` (default `5000`), no Zip Slip (`../`), no symlinks.
  - At least 1 supported `.java` or `.py` file after ignoring build/vendor directories.
- **Response `201 Created` (or `200 OK`):**
```json
{
  "project_id": "proj_7f9c2a1b",
  "run_id": "run_3d8e104c",
  "name": "sample-project",
  "status": "COMPLETED",
  "created_at": "2026-11-29T16:16:12Z",
  "language_summary": {
    "java_files": 12,
    "python_files": 8,
    "total_supported_files": 20
  },
  "summary_counts": {
    "nodes": 142,
    "edges": 218,
    "cycles": 2
  },
  "diagnostics": {
    "warnings": []
  }
}
```
- **Error Responses:**
  - `400 Bad Request`: Missing file, invalid ZIP format, Zip Slip detected, no `.java`/`.py` files found.
  - `413 Payload Too Large`: Archive exceeds compressed, uncompressed, or entry-count limits.
  - `422 Unprocessable Entity`: All source files failed to parse.
  - `502 Bad Gateway` / `504 Gateway Timeout`: Python analysis service unreachable or timed out (returns sanitized error message; never leaks local paths or stack traces).

### 1.3 `GET /api/projects`
List analyzed projects (for dashboard project selector).
- **Query Params:** `page` (default `0`), `size` (default `20`).
- **Response `200 OK`:** Paginated list of project summaries (`project_id`, `name`, `created_at`, `language_summary`, `status`).

### 1.4 `GET /api/projects/{id}`
Retrieve project metadata, summary counts, latest analysis run status, and diagnostics.
- **Response `200 OK`:**
```json
{
  "project_id": "proj_7f9c2a1b",
  "run_id": "run_3d8e104c",
  "name": "sample-project",
  "status": "COMPLETED",
  "created_at": "2026-11-29T16:16:12Z",
  "language_summary": {
    "java_files": 12,
    "python_files": 8,
    "total_supported_files": 20
  },
  "summary_counts": {
    "nodes": 142,
    "edges": 218,
    "cycles": 2
  },
  "latest_run": {
    "run_id": "run_3d8e104c",
    "project_id": "proj_7f9c2a1b",
    "started_at": "2026-11-29T16:16:10Z",
    "finished_at": "2026-11-29T16:16:12Z",
    "status": "COMPLETED",
    "schema_version": "1.0.0",
    "error_summary": null
  },
  "diagnostics": {
    "warnings": []
  }
}
```
- **Error:** `404 Not Found` if `project_id` does not exist.

### 1.4b `DELETE /api/projects/{id}` & Run History (`/runs`, `/nodes`)
- `DELETE /api/projects/{id}`: Deletes the project and cascades to all `analysis_runs`, `nodes`, `edges`, and `metrics` (`204 No Content`, or `404` if missing).
- `GET /api/projects/{id}/runs`: Lists analysis runs for the project ordered newest first.
- `GET /api/projects/{id}/runs/{runId}`: Retrieves a specific run snapshot.
- `GET /api/projects/{id}/nodes?nodeId=...` & `GET /api/projects/{id}/nodes/{nodeId}`: Retrieves node metadata plus incoming and outgoing edges.

### 1.5 `GET /api/projects/{id}/graph`
Return filtered graph nodes and edges. Designed to keep payloads small for large repositories (Guide Section 10).
- **Query Parameters:**
  - `language` (optional): `all` (default), `java`, `python`
  - `granularity` (optional): `file` (recommended default for large graphs), `symbol`, `all`
  - `nodeKind` (optional, repeatable/comma-separated): `package`, `module`, `file`, `class`, `interface`, `function`, `method`
  - `edgeKind` (optional, repeatable/comma-separated): `imports`, `contains`, `inherits`, `implements`, `calls`, `depends_on`
  - `search` (optional): Case-insensitive substring match against `name` or `file_path`
  - `focusNodeId` (optional): Center node for neighborhood subgraph
  - `depth` (optional, default `1`, max `3`): Hop radius around `focusNodeId`
  - `limit` (optional, default `300`, max `1500`) & `offset` (optional, default `0`): Node pagination
- **Response `200 OK`:**
```json
{
  "project_id": "proj_7f9c2a1b",
  "schema_version": "1.0.0",
  "filters_applied": {
    "language": "all",
    "granularity": "file",
    "limit": 300,
    "offset": 0
  },
  "total_matching_nodes": 20,
  "truncated": false,
  "nodes": [
    {
      "id": "src/service/UserService.java::UserService",
      "name": "UserService",
      "kind": "class",
      "language": "java",
      "file_path": "src/service/UserService.java",
      "start_line": 8,
      "end_line": 74
    }
  ],
  "edges": [
    {
      "source": "src/controller/UserController.java::UserController",
      "target": "src/service/UserService.java::UserService",
      "kind": "imports",
      "evidence_file": "src/controller/UserController.java",
      "evidence_line": 22,
      "confidence": "static"
    }
  ]
}
```
*(Note: Backend never returns full source file contents in graph payloads.)*

### 1.6 `GET /api/projects/{id}/metrics`
Return repository summary counts, detected circular dependency components/paths, and per-node structural coupling metrics.
- **Query Parameters:**
  - `edgeKind` (optional, default `depends_on`): Which dependency edge projection cycles and metrics evaluate: `depends_on`, `imports`, `inherits`, `implements`, or `calls`. Non-coupling kinds (such as `contains`) or unknown values return HTTP `400 INVALID_EDGE_KIND`.
    - Canonical entity granularities: `depends_on` $\to$ `file`; `imports` $\to$ `file`, `module`, `package`, `class`, `interface`, `function`; `inherits`/`implements` $\to$ `class`, `interface`; `calls` $\to$ `function`, `method`.
  - `runId` (optional): Scope metrics to a specific `analysis_runs.run_id` snapshot.
  - `sortBy` (optional, default `in_degree`): `in_degree`, `out_degree`, `total_degree`.
  - `limit` (optional, default `100`, max `500`): Top nodes returned in ranked list.
- **Response `200 OK`:**
```json
{
  "project_id": "proj_7f9c2a1b",
  "run_id": "run_3d8e104c",
  "analysis_edge_kind": "depends_on",
  "summary": {
    "total_nodes": 142,
    "total_edges": 218,
    "nodes_by_language": { "java": 90, "python": 52 },
    "nodes_by_kind": { "file": 20, "class": 25, "method": 97 },
    "edges_by_kind": { "imports": 38, "contains": 122, "calls": 30, "depends_on": 28 },
    "cycle_count": 1,
    "nodes_in_cycles": 3
  },
  "cycles": [
    {
      "scc_id": "scc_1",
      "edge_kind": "depends_on",
      "members": [
        "src/a/ServiceA.java",
        "src/b/ServiceB.java",
        "src/c/ServiceC.java"
      ],
      "sample_path": [
        "src/a/ServiceA.java",
        "src/b/ServiceB.java",
        "src/c/ServiceC.java",
        "src/a/ServiceA.java"
      ],
      "is_self_loop": false
    }
  ],
  "node_metrics": [
    {
      "node_id": "src/service/UserService.java",
      "name": "UserService.java",
      "kind": "file",
      "language": "java",
      "in_degree": 5,
      "out_degree": 2,
      "in_cycle": false,
      "scc_id": null
    }
  ],
  "caveat": "Metrics indicate structural review candidates, not proof of poor design."
}
```

### 1.7 `GET /api/projects/{id}/impact/{nodeId}`
Compute and return the **potential impact set** for a selected node by traversing reverse dependency edges.
- **Path Params:**
  - `id`: Project ID
  - `nodeId`: URL-encoded stable node ID (or passed via query param `?nodeId=...` fallback if node IDs contain `::` or `/` — **recommended: support both path param and `?nodeId=` query param / POST body fallback**, and URL-encode `nodeId` cleanly in client calls). Let's explicitly support `/api/projects/{id}/impact?nodeId=...` as well as `/api/projects/{id}/impact/{nodeId}` to prevent Spring matrix/slash URL issues with `/` in file paths!
- **Query Params:**
  - `maxHops` (optional, default `3`, range `1..6`)
  - `edgeKinds` (optional, default `depends_on`)
- **Response `200 OK`:**
```json
{
  "project_id": "proj_7f9c2a1b",
  "target_node": {
    "id": "src/service/UserService.java",
    "name": "UserService.java",
    "kind": "file",
    "language": "java"
  },
  "max_hops": 3,
  "edge_kinds_traversed": ["depends_on"],
  "label": "Potential Impact Set (static reverse dependency traversal; not a guarantee of runtime failure)",
  "total_impacted_nodes": 2,
  "impacted_nodes": [
    {
      "node_id": "src/controller/UserController.java",
      "name": "UserController.java",
      "kind": "file",
      "language": "java",
      "hop_distance": 1,
      "shortest_path": [
        {
          "from": "src/controller/UserController.java",
          "to": "src/service/UserService.java",
          "kind": "depends_on",
          "evidence_file": "src/controller/UserController.java",
          "evidence_line": 22
        }
      ]
    }
  ]
}
```

### 1.8 `GET /api/projects/{id}/report`
Export analysis summary, structural metrics, cycles, and graph edges/nodes.
- **Query Params:**
  - `format`: `json` (default) or `csv`
- **Response `200 OK`:**
  - `format=json`: `application/json` with `Content-Disposition: attachment; filename="codeatlas-report-{id}.json"`.
  - `format=csv`: `text/csv` with `Content-Disposition: attachment; filename="codeatlas-report-{id}.csv"` containing tabular node metrics, cycle membership, and dependency edge summary.

### 1.9 Public API Error Envelope
All Spring Boot `4xx`/`5xx` errors return sanitized JSON without stack traces or internal filesystem paths:
```json
{
  "error_code": "ZIP_SLIP_DETECTED",
  "message": "Path traversal ('..') detected in ZIP archive.",
  "status": 400,
  "timestamp": "2026-11-30T01:50:00Z"
}
```

---

## 2. Internal Service API (Spring Boot $\leftrightarrow$ Python FastAPI)

The Python FastAPI service binds by default to loopback (`http://127.0.0.1:8001`) and is **not** exposed directly to end users; only Spring Boot calls it.
- **Authentication (`X-Internal-Token`):** When `INTERNAL_API_TOKEN` is configured, all `/internal/*` routes require a matching `X-Internal-Token` header (missing or invalid tokens return HTTP `401 UNAUTHORIZED`), while `GET /health` remains unauthenticated for readiness probes.
- **Workspace Path Guard:** `ALLOW_WORKSPACE_PATH` defaults to `false` (rejecting filesystem `workspace_path` requests with `403 FORBIDDEN`); when explicitly enabled, paths are strictly confined beneath `ALLOWED_WORKSPACE_ROOT`.
- **API Docs Toggle:** Setting `ENABLE_API_DOCS=false` disables `/docs`, `/redoc`, and `/openapi.json` (returning HTTP `404`).

### 2.1 `GET /health`
Returns FastAPI readiness, service version, Python version, FastAPI version, NetworkX version, schema version, and UTC timestamp.

### 2.2 `POST /internal/analyze`
Accepts discovered Python source files (or an explicit `workspace_path`) + optional Java graph JSON; parses Python AST, normalizes/merges both graphs, computes cycles and structural metrics, and returns the unified graph package (`graph`, top-level `nodes`/`edges`, `cycles`, `node_metrics`, `summary`, `diagnostics`, `caveat`).
- **Request Payload:**
```json
{
  "schema_version": "1.0.0",
  "project_id": "proj_7f9c2a1b",
  "run_id": "run_3d8e104c",
  "python_files": [
    {
      "file_path": "analytics/pipeline.py",
      "content": "import os\n..."
    }
  ],
  "java_graph": {
    "nodes": [],
    "edges": []
  }
}
```
- **Response Payload (`200 OK`):**
```json
{
  "schema_version": "1.0.0",
  "project_id": "proj_7f9c2a1b",
  "run_id": "run_3d8e104c",
  "project_metadata": {},
  "nodes": [],
  "edges": [],
  "graph": {},
  "cycles": [],
  "node_metrics": [],
  "summary": {},
  "diagnostics": {
    "python_parse_errors": [],
    "warnings": []
  },
  "caveat": "Metrics indicate structural review candidates, not proof of poor design."
}
```

### 2.3 `POST /internal/impact`, `/internal/metrics`, `/internal/cycles`, `/internal/filter`, `/internal/report`
- `POST /internal/impact`: Computes reverse-dependency BFS impact paths on demand with `POTENTIAL IMPACT SET` labeling and line-level evidence steps. Enforces `max_hops <= MAX_IMPACT_HOPS` dynamically (`400 BAD_REQUEST` if exceeded, `422 VALIDATION_ERROR` if negative; `null` uses server default).
- `POST /internal/metrics`: Computes NetworkX coupling metrics and SCC cycles for a requested dependency `edge_kind`, resolving canonical `node_kinds` per `edge_kind` when omitted.
- `POST /internal/cycles`: Detects strongly connected dependency cycles across requested dependency edge kinds.
- `POST /internal/filter`: Computes non-mutating filtered/neighborhood subgraphs (`languages`, `node_kinds`, `edge_kinds`, `file_path`, `search`, `focus_node_id`, `depth`).
- `POST /internal/report`: Compiles summary metrics, cycles, dependency edges, and optional impact results (also enforcing `MAX_IMPACT_HOPS` when `target_node_id` is provided).
