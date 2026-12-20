# CodeAtlas — Implementation Plan & Roadmap

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 13, 17, 21)  
> **Core Principle:** Build incrementally in small, verifiable vertical slices. Prove the shared schema and parsers on tiny fixtures before wiring full UI and advanced features.

---

## 1. Recommended Build Order (Guide Section 17)

1. **Contract First:** Lock down the Shared JSON Graph Schema (`shared/graph-schema/`) and REST API contracts before writing parsers or UI.
2. **Fixture-Driven Parsers:** Create tiny, clean Java and Python sample repositories in `sample-repositories/` and prove both JavaParser and Python `ast` emit schema-valid JSON.
3. **Graph Engine:** Build normalization, typed edges (`depends_on` derivation), NetworkX SCC cycle detection, coupling metrics, and reverse-BFS change-impact traversal with `pytest`.
4. **Backend Orchestration & Storage:** Wire Spring Boot ZIP security validation, discovery, JavaParser execution, FastAPI integration, SQLite persistence, and filtered query/export endpoints with JUnit integration tests.
5. **Interactive Frontend:** Build React + TypeScript + Cytoscape.js graph view, filters, node inspector, cycle viewer, impact analyzer, and JSON/CSV export triggers.
6. **Hardening & Evaluation:** Test malformed code, unsafe ZIPs, larger repositories; benchmark precision/recall/F1, runtime, and memory; produce viva & submission deliverables.

---

## 2. Phased Implementation Roadmap (Aligned to 16-Week Guide)

### Phase 0 — Planning & Repository Setup (Weeks 1–2) *(Current Phase)*
- **Deliverables:**
  - Complete project specification, architecture, DB design, API contract, testing strategy, and team allocation docs.
  - Finalized `shared/graph-schema/` specification.
  - Clean directory structure and `.env.example` / `.gitignore`.
- **Exit Criteria:** Team and advisor/reviewer approve MVP scope, architecture, shared schema, and API contract; MVP scope frozen.

### Phase 1 — Shared Schema & Sample Fixtures (Week 2–3)
- **Deliverables:**
  - Formal JSON Schema (`shared/graph-schema/graph.v1.schema.json`) and valid sample fixture JSON.
  - Controlled sample repositories in `sample-repositories/`:
    - `java-sample-mini/` (packages, classes, interfaces, inheritance, calls, intentional 2-node/3-node cycle)
    - `python-sample-mini/` (packages, relative/absolute imports, classes, functions, intentional cycle)
    - `mixed-polyglot-mini/` (both Java and Python components in one ZIP)
    - `unsafe-zip-fixtures/` (generated during tests: zip-slip and oversized-entry test cases)
- **Exit Criteria:** Sample fixtures manually labeled with ground-truth dependencies and expected cycles for accuracy verification.

### Phase 2 — Parser Prototypes (Weeks 3–4)
- **Deliverables:**
  - **JavaParser module (`java-backend`):** Extracts packages, files, classes, interfaces, methods, imports, `contains`, `inherits`, `implements`, and intra-repo `calls` into schema-valid JSON.
  - **Python AST module (`python-service`):** Extracts packages/modules, files, classes, functions/methods, imports (absolute & relative), `contains`, `inherits`, and intra-repo `calls` into schema-valid JSON.
  - Unit tests (JUnit 5 + pytest) verifying both parsers against `java-sample-mini` and `python-sample-mini`.
- **Exit Criteria:** Both parsers independently emit JSON conforming to `graph.v1.schema.json` with $\ge 90\%$ precision on labeled mini fixtures.

### Phase 3 — Graph Normalization & NetworkX Engine (Weeks 5–6)
- **Deliverables:**
  - Graph normalizer merging Java + Python parser outputs and deriving file-level and symbol-level `depends_on` edges.
  - Cycle detector using `networkx.strongly_connected_components` (handling multi-node SCCs and self-loops) + cycle path extraction.
  - Structural metrics calculator (`in_degree`, `out_degree`, `cycle_membership`, language/kind distributions).
  - FastAPI `/health` and `/internal/analyze` endpoints.
- **Exit Criteria:** Deterministic `pytest` suite passes for cyclic, acyclic, self-loop, disconnected, and mixed-language test graphs.

### Phase 4 — Spring Boot Backend, Security & SQLite Persistence (Weeks 7–8)
- **Deliverables:**
  - Spring Boot project scaffold with SQLite schema initialization (`projects`, `analysis_runs`, `nodes`, `edges`, `metrics`).
  - `ZipSecurityValidator` (Zip Slip, zip bomb ratio/size, entry count, extension filtering, isolated UUID workspace + guaranteed cleanup).
  - End-to-end orchestration: `POST /api/projects` $\to$ JavaParser $\to$ FastAPI `/internal/analyze` $\to$ SQLite save.
  - Read APIs: `GET /api/projects/{id}`, `GET /api/projects/{id}/graph` (with filtering & pagination), `GET /api/projects/{id}/metrics`, `GET /api/projects/{id}/report` (JSON & CSV), `GET /health`.
- **Exit Criteria:** Uploading `mixed-polyglot-mini.zip` via `curl`/REST returns persisted combined Java+Python graph, cycles, metrics, and valid JSON/CSV export.

### Phase 5 — Interactive Frontend Dashboard (Weeks 9–10)
- **Deliverables:**
  - React + TypeScript + Vite + Tailwind CSS application.
  - ZIP upload & project status screen.
  - Cytoscape.js interactive graph canvas (color-coded by language/kind, directional arrows, layout controls, zoom/pan/fit).
  - Search & filter sidebar (language, granularity: file vs. symbol, node kind, edge kind, neighborhood depth).
  - Node detail inspector (file path, line range, metrics, incoming/outgoing evidence edges).
  - Cycles panel (highlight cycle subgraph on click) and JSON/CSV download controls.
- **Exit Criteria:** User can upload a ZIP in the browser, inspect the graph, filter nodes/edges, inspect a dependency cycle, and export a report without CLI intervention.

### Phase 6 — Change-Impact Analysis Feature (Weeks 11–12)
- **Deliverables:**
  - Reverse dependency BFS engine in `python-service` (and/or indexed query service) returning `potential_impact_set`, hop distances, edge kinds, and evidence paths.
  - `GET /api/projects/{id}/impact/{nodeId}` endpoint with `maxHops` and `edgeKinds` parameters.
  - Frontend Change-Impact explorer highlighting impacted nodes by hop distance (e.g., hop 1 vs. hop 2 vs. hop 3) with clear *"Potential Impact Set"* labeling and path drawer.
  - Controlled change-impact test cases comparing predicted set vs. ground truth.
- **Exit Criteria:** Impact analysis runs end-to-end from UI node selection and passes controlled precision/recall test cases.

### Phase 7 — Integration Hardening & Error Handling (Week 13)
- **Deliverables:**
  - Graceful handling of syntax errors in uploaded files (partial parse diagnostics instead of 500 crashes).
  - Malformed/corrupt/empty/non-source ZIP handling, Zip Slip & zip-bomb rejection tests.
  - Large-graph UI responsiveness (default file-level granularity for large repos, node/edge limit warnings, neighborhood mode).
  - End-to-end automated test suite (`tests/`).
- **Exit Criteria:** Security negative tests pass; malformed input yields clean 4xx/warning responses; temporary folders are verified empty after runs.

### Phase 8 — Benchmarking & Evaluation (Week 14)
- **Deliverables:**
  - Evaluation run on small, medium, and larger open-source Java and Python repositories (commit hashes recorded).
  - Precision, recall, and F1 tables for dependency extraction and change-impact analysis.
  - Runtime, peak memory, node/edge count, and failure-rate tables with recorded hardware/software environment.
  - Documented false positives, false negatives, and static-analysis limitations.
- **Exit Criteria:** `docs/evaluation-plan.md` populated with reproducible experimental evidence.

### Phase 9 — Documentation, Demo & Viva Preparation (Weeks 15–16)
- **Deliverables:**
  - Final report, architecture diagrams, screenshots, reproducible local startup instructions (`README.md`).
  - Optional `docker-compose.yml` only after all three services run cleanly independently.
  - Team viva rehearsal covering architecture, algorithms, schema, metrics, limitations, and live demo.
- **Exit Criteria:** All items in `CodeAtlas_Final_Year_Project_Guide (1).pdf` Section 19 Deliverables Checklist verified complete.

---

## 3. Scope Reduction Contingency (If Schedule Tightens)
Per Guide Section 13:
- **Cut first (never in MVP):** GitHub URL import, commit comparison, AI explanations, additional languages, PDF report styling, Docker Compose.
- **Never cut:** ZIP security validation, shared schema tests, cycle detection, change-impact evidence paths, automated tests, and quantitative evaluation.
