# CodeAtlas — Project Progress Log

> **Workspace:** `C:\Users\satya\OneDrive\Desktop\CodeAtlas`  
> **Primary Specification:** `CodeAtlas_Final_Year_Project_Guide (1).pdf`  
> **Current Phase:** Phases 0–13 Complete — Final-Year Project Submission & Viva Ready

---

## Status Summary

| Phase | Milestone | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Workspace Inspection, PDF Analysis, Architecture & Documentation | **Completed** | Specification PDF analyzed; core planning, architecture, API, DB, and testing docs created (subsequently migrated cleanly to `C:\Users\satya\OneDrive\Desktop\CodeAtlas`). |
| **Phase 1** | Shared Graph Schema & Labeled Sample Repositories | **Completed** | Created `graph.v1.schema.json`, 3 labeled sample repositories, manual expected graph/analysis JSON fixtures, schema docs, and `10/10` passing validation tests. |
| **Phase 2A** | JavaParser AST Source Code Parser | **Completed** | Configured Maven `3.9.9` and JavaParser `3.26.2`; implemented `JavaSourceParser` (`java-backend/`) with schema-compliant JSON extraction and JUnit 5 tests. |
| **Phase 2B** | Python AST Source Code Parser | **Completed** | Created isolated `python-service/.venv` (`pytest 9.2.0`, `jsonschema 4.26.0`); implemented `PythonSourceParser` (`python-service/app/parsers/`) with exact fixture/schema parity. |
| **Phase 3** | Graph Normalizer & NetworkX Analysis Engine | **Completed** | Implemented normalizer, SCC cycle detector, coupling metrics, reverse-BFS change-impact, and non-mutating filters (`python-service/app/graph/`) using `networkx 3.7`. |
| **Phase 4A–4D** | Spring Boot Gateway, FastAPI Service, SQLite & Integration Hardening | **Completed** | Spring Boot `3.4.3` + SQLite 5-table WAL schema + `ZipSecurityValidator` + FastAPI `/internal/*` integration, error mapping, CORS, neighborhood filtering, and parity tests. |
| **Phase 5A–5B** | Complete React Frontend Application & Backend Integration | **Completed** | React `18.3` + TypeScript `5.7` + Vite `6` + Tailwind CSS + Cytoscape.js + all 8 interactive pages, JSON/CSV exports, and Vitest + RTL suite. |
| **Phase 6** | Full-System Host Verification | **Completed** | Verified active workspace prerequisites (Oracle JDK `23`, Maven `3.9.9`, Python `3.14.10`, Node `v24.11.1`) and full-stack upload/export/delete/security flows. |
| **Phase 7A–7B** | Quality, UX, Accessibility & Production Deployment Hardening | **Completed** | Responsive UI, keyboard navigation, error recovery, Vite `manualChunks`, `prod` Spring profile, `ENABLE_API_DOCS` toggle, `.env.example` templates, and `docs/deployment.md`. |
| **Phase 8A–8D** | Audit Defect Resolution (`INT-1`, `FE-1`, `PY-1`, `SEC-1`) | **Completed** | Fixed edge-kind node granularity, stale Architecture Map node selection on switch, dynamic `MAX_IMPACT_HOPS`, and `X-Internal-Token` + confined `workspace_path` security. |
| **Phase 9A–9B** | Parser Accuracy & Completeness (`ACC-1` & `ACC-2`) | **Completed** | Added Java 17 `enum`/`record`/`@interface`/`import static` extraction and Python PEP 420 namespace package (`src/` & wrapper directory) resolution. |
| **Phase 10** | Automated Browser End-to-End Testing (`NFR-3`) | **Completed** | Added self-contained Playwright suite (`tests/e2e/codeatlas.e2e.spec.ts`) covering all 10 user journeys against live FastAPI + Spring Boot + SQLite + Vite (`10/10` passing); fixed `ChangeImpactPage` stale switch race and favicon 404. |
| **Phase 11** | Experimental Evaluation & Scaling Benchmarks (`NFR-2` & `JB-1`) | **Completed** | Measured extraction/cycle/impact P/R/F1 (`0.92` `depends_on` P/R, `1.0` SCC F1, `0.89` impact F1) and `20`–`300` file scaling (`0.33s`–`3.44s`, `0%` errors) in [`docs/evaluation-plan.md`](./docs/evaluation-plan.md). |
| **Phase 12** | Final Technical Docs, Stale Path Cleanup, Screenshots & Hardened Prod Check | **Completed** | Reconciled docs, Mermaid diagrams, `docs/user-manual.md`, `docs/final-testing-report.md`, and verified live `vite preview` + `prod` stack (`8` screenshots in `docs/screenshots/`). |
| **Phase 13** | Final Academic Report, Presentation Slides & Viva Preparation | **Completed** | Created [`docs/final-project-report.md`](./docs/final-project-report.md), [`docs/presentation-slides.md`](./docs/presentation-slides.md), [`docs/live-demo-script.md`](./docs/live-demo-script.md), [`docs/viva-qa-guide.md`](./docs/viva-qa-guide.md), and [`docs/final-completion-checklist.md`](./docs/final-completion-checklist.md). |

---

## Chronological Log

### 2026-11-29 — Fresh Start & Phase 0 Planning Completed
- Verified clean project root at `D:\college\7th sem\CodeAtlas` containing `CodeAtlas_Final_Year_Project_Guide (1).pdf` and zero legacy files.
- Read and extracted all requirements, constraints, schema contracts, API endpoints, DB options, team allocation, testing/evaluation criteria, security rules, and deliverables checklist from `CodeAtlas_Final_Year_Project_Guide (1).pdf`.
- Created core project documentation:
  - `PROJECT_SPEC.md`
  - `SYSTEM_ARCHITECTURE.md`
  - `IMPLEMENTATION_PLAN.md`
  - `API_DOCUMENTATION.md`
  - `DATABASE_DESIGN.md`
  - `TEAM_ALLOCATION.md`
  - `TESTING_STRATEGY.md`
  - `README.md`
  - `PROGRESS.md`
- Created `docs/` technical guides & diagrams (`architecture-diagrams.md`, `api-contract.md`, `evaluation-plan.md`, `security-and-validation.md`, `viva-and-deliverables.md`).
- Created `.gitignore`, `.env.example`, and clean modular directory structure without premature application code or dependency installation.
- **Stopped at Phase 0 gate** awaiting user review and approval before beginning Phase 1.

### 2026-11-29 — Phase 1 Shared Graph Schema & Labeled Sample Repositories Completed
- Created Draft 2020-12 schema `shared/graph-schema/graph.v1.schema.json` covering schema version, project metadata, nodes (`project`, `package`, `module`, `file`, `class`, `interface`, `function`, `method`), edges (`imports`, `contains`, `inherits`, `implements`, `calls`, `depends_on`), relative POSIX paths, line numbers, and evidence metadata.
- Created three small, manually labeled sample repositories under `sample-repositories/`:
  - `java-sample-mini` (5 Java files; interface, inheritance, calls, intentional `OrderService.java <-> BillingService.java` cycle)
  - `python-sample-mini` (5 Python files; package, modules, inheritance, functions/methods, relative import, intentional `auth.py <-> audit.py` cycle)
  - `mixed-polyglot-mini` (3 Java + 4 Python files; combined polyglot tree with one intentional cycle per language)
- Created manually labeled ground-truth graph and analysis fixtures under `shared/graph-schema/fixtures/` (`*.expected-graph.json` and `*.expected-analysis.json` including cycles, file metrics, and reverse-BFS change-impact sets).
- Created reusable schema/semantic validator (`shared/graph-schema/validator.py`) and automated `unittest` suite (`shared/graph-schema/tests/test_graph_schema.py`) — 10/10 tests passing.
- Documented schema conventions and JavaParser / Python AST contract usage in `shared/graph-schema/README.md` and `sample-repositories/README.md`.
- **Stopped at Phase 1 gate** awaiting user approval before beginning Phase 2.

### 2026-11-29 — Phase 2A Java Source Code Parser Completed
- Installed Eclipse Temurin JDK `17.0.21.1` and configured Apache Maven `3.9.9` inside `.tools/` (gitignored).
- Created `java-backend/pom.xml` with `javaparser-symbol-solver-core` (`3.26.2`), `jackson-databind` (`2.18.2`), and `junit-jupiter` (`5.11.4`).
- Implemented modular JavaParser extractor (`JavaSourceParser`, `JavaSymbolIndex`, `JavaRelationshipExtractor`, and schema DTO records) extracting packages, files, classes, interfaces, methods/constructors, `contains`, `imports`, `inherits`, `implements`, and intra-repo `calls` while distinguishing resolved, external, and unresolved calls and handling malformed/missing files gracefully.
- Verified 6/6 JUnit 5 tests pass (`JavaSourceParserTest`), matching all 26 expected nodes and 36 raw AST edges in `java-sample-mini.expected-graph.json`, and validated serialized JSON output against `shared/graph-schema/graph.v1.schema.json` with 0 errors.
- **Stopped at Phase 2A gate** awaiting user approval before implementing Phase 2B (Python AST parser).

### 2026-11-29 — Phase 2B Python AST Source Code Parser Completed
- Created isolated virtual environment at `python-service/.venv` (Python 3.14.0) with `pytest 9.2.0` and `jsonschema 4.26.0`, leaving global Python untouched.
- Implemented `PythonSourceParser`, `PythonSymbolIndex`, and parser diagnostic models in `python-service/app/parsers/` using Python's built-in `ast` module (data-only parsing, zero code execution).
- Verified 8/8 `pytest` tests in `python-service/tests/test_python_ast_parser.py` pass: exact match on all 22 nodes and 31 raw AST edges in `python-sample-mini.expected-graph.json` and the Python subtree of `mixed-polyglot-mini.expected-graph.json`, decorator declaration line consistency, relative/absolute imports, syntax error isolation, external vs. unresolved call diagnostics, and `validator.py` schema compliance.
- Documented parser design, identifier rules, and known limitations in `python-service/README.md`.
- **Stopped at Phase 2B gate** awaiting user approval before starting Phase 3 (Graph Normalizer, NetworkX & FastAPI).

### 2026-11-29 — Phase 3 Graph Normalization & NetworkX Analysis Engine Completed
- Installed `networkx 3.7` inside `python-service/.venv` without modifying global Python.
- Implemented modular graph engine inside `python-service/app/graph/`:
  - `normalizer.py`: validates inputs, merges single/multi-language graphs, detects conflicting definitions, deduplicates nodes/edges, preserves raw AST edges, and derives file-level `depends_on` edges cleanly.
  - `cycles.py`: NetworkX SCC (`nx.strongly_connected_components`) detecting multi-node cycles and self-loops while ignoring `contains` and acyclic chains.
  - `metrics.py`: deterministic `in_degree`, `out_degree`, `total_degree`, `in_cycle`, `direct_dependencies`, `direct_dependents`, and repo summary counts.
  - `impact.py`: reverse-BFS traversal labeled `POTENTIAL IMPACT SET` with bounded/unlimited depth, cycle safety, and evidence paths.
  - `filters.py`: non-mutating language, node kind, edge kind, file path, search, and neighborhood depth filtering.
- Verified 26/26 `pytest` tests pass (`18` new Phase 3 tests + `8` existing Phase 2B tests), matching all 3 expected graph JSONs and all 3 expected analysis JSONs (`java-sample-mini`, `python-sample-mini`, `mixed-polyglot-mini`) with zero fixture modifications.
- Created `python-service/app/graph/README.md` and updated root `README.md`.
- **Stopped at Phase 3 gate** awaiting user approval before starting Phase 4.

### 2026-11-29 — Phase 4A Spring Boot Backend Foundation & SQLite Persistence Completed
- Configured Spring Boot `3.4.3` (`Java 17`, `Maven 3.9.9`) in `java-backend/pom.xml` with `spring-boot-starter-web`, `spring-boot-starter-jdbc`, `sqlite-jdbc 3.47.1.0`, `commons-compress 1.27.1`, `json-schema-validator 1.5.4`, and existing `javaparser-symbol-solver-core 3.26.2`.
- Implemented SQLite 5-table schema (`projects`, `analysis_runs`, `nodes`, `edges`, `metrics`) with `PRAGMA foreign_keys = ON` cascade deletes and WAL mode (`src/main/resources/schema.sql`, `SqliteConfig`, `entity/`, `repository/`).
- Implemented `ZipSecurityValidator` & `WorkspaceManager` enforcing Zip Slip, path traversal, symlink detection, duplicate paths, upload/uncompressed/single-file/entry-count/compression-ratio limits, ZIP magic bytes, UTF-8 text checks, UUID isolation, and guaranteed `finally` cleanup.
- Integrated existing `JavaSourceParser` with `GraphSchemaValidator` (`graph.v1.schema.json`), `@Transactional` `GraphPersistenceService`, `ProjectService`, and REST controllers (`HealthController`, `ProjectController`, `GraphController`, `GlobalExceptionHandler`).
- Verified 17/17 JUnit 5 tests pass (`5` Spring Boot integration + `6` ZIP security + `6` existing JavaParser regression tests) using isolated temporary SQLite databases.
- Documented backend module in `java-backend/README.md`.
- **Stopped at Phase 4A gate** awaiting user approval before starting Phase 4B.

### 2026-11-29 — Full Autonomous Execution Baseline Verified
- Confirmed clean baseline prior to Part 2 implementation:
  - Python `3.14.0` (`python-service/.venv`): `26/26` pytest tests passing (`networkx 3.7`, `jsonschema 4.26.0`, `pytest 9.2.0`).
  - Java `17.0.21.1` / Spring Boot `3.4.3` / Maven `3.9.9`: `17/17` JUnit 5 tests passing (`5` integration, `6` ZIP security, `6` JavaParser regression).
  - Node `v24.11.1` / npm `11.6.2` available for frontend setup.

### 2026-11-30 — Phase 4B FastAPI Python Analysis Service Completed
- Realigned `python-service/.venv` launcher to local Python `3.14.10` preserving all existing dependencies (`fastapi 0.165.0`, `uvicorn 0.55.0`, `pydantic 2.14.4`, `networkx 3.7`, `jsonschema 4.26.0`, `httpx 0.29.0`, `pytest 9.2.0`).
- Implemented modular FastAPI application structure:
  - `python-service/app/config.py`: environment-backed `Settings` (`PYTHON_SERVICE_HOST`, `PYTHON_SERVICE_PORT`, `LOG_LEVEL`, `MAX_IMPACT_HOPS`, `CORS_ALLOW_ORIGINS`).
  - `python-service/app/main.py`: `create_app()` factory, `CORSMiddleware`, structured logging, and consistent sanitized JSON exception handlers for `HTTPException`, `RequestValidationError`, and unhandled `500` errors.
  - `python-service/app/api/schemas.py`: Pydantic v2 request and response models preserving `graph.v1.schema.json` serialization rules (keeping nullable required fields while omitting absent optional properties).
  - `python-service/app/services/analysis_service.py` & `python-service/app/api/routes.py`: `/health`, `/internal/analyze` (supporting `python_files` + `java_graph` payloads as well as `workspace_path` directories, minimal `{nodes, edges}` Java envelopes, and `UNSUPPORTED_FILE` / `MALFORMED_FILE` diagnostics), `/internal/metrics`, `/internal/cycles`, `/internal/impact`, `/internal/filter`, and `/internal/report`.
- Verified `36/36` `pytest` tests pass (`10` FastAPI service tests + `18` Phase 3 graph-engine tests + `8` Phase 2B Python AST parser tests), `10/10` shared schema `unittest` tests pass, and live Uvicorn startup responds on `GET /health`.
- Updated `python-service/README.md` and `PROGRESS.md`.
- **Stopped at Phase 4B gate** awaiting user approval before starting Phase 4C (Spring Boot <-> FastAPI integration).

### 2026-11-30 — Phase 4C Backend Integration (Spring Boot <-> FastAPI) Completed
- Added configurable Python service integration properties (`codeatlas.python-service.base-url`, `connect-timeout-ms`, `read-timeout-ms`, `health-timeout-ms`) in `CodeAtlasProperties.java` and `application.properties`, plus typed exceptions (`BadGatewayException`, `GatewayTimeoutException`, `ConflictException`).
- Implemented `com.codeatlas.client.python.PythonAnalysisClient` and `PythonServiceDtos` using Spring `RestClient` + `SimpleClientHttpRequestFactory` with bounded timeouts, response schema/completeness validation, structured logging, and sanitized error mapping (`502`, `504`, `400`, `404`, `409`, `422`).
- Connected `ProjectService.createProjectFromZip`, `HealthController`, `GraphController`, and `GraphPersistenceService`:
  - Orchestrates Java-only, Python-only, and Mixed polyglot ZIP archives through `JavaSourceParser` and FastAPI `/internal/analyze`, validates unified graphs via `GraphSchemaValidator`, and persists normalized nodes, edges (including `depends_on`), `repo_summary`, `scc_cycle`, `node_coupling`, `parse_summary`, and `parse_diagnostics` in SQLite.
  - Protects previously saved runs/projects on failed analyses (`FAILED` run status, zero partial rows, workspace cleanup in `finally`) and rejects duplicate run persistence (`409 DUPLICATE_ANALYSIS_RUN`).
  - Exposed `/health` (DB + Python readiness), `/api/projects/{id}/graph` (with `granularity`), `/api/projects/{id}/metrics`, `/api/projects/{id}/impact` (query & path param), and `/api/projects/{id}/report` (JSON & CSV).
- Added focused unit and integration tests (`PythonAnalysisClientTest`, `Phase4CEndToEndIntegrationTest` against live FastAPI Uvicorn, `Phase4CFailureHandlingTest`, and updated `CodeAtlasBackendIntegrationTest`).
- Verification commands & results:
  - Maven (`$env:JAVA_HOME = "C:\Program Files\Java\jdk-23"; & "C:\Users\satya\OneDrive\Desktop\CodeAtlas\.tools\apache-maven-3.9.9\bin\mvn.cmd" -o -f "C:\Users\satya\OneDrive\Desktop\CodeAtlas\java-backend\pom.xml" test`): **26/26 passed** (`4` `PythonAnalysisClientTest`, `5` `CodeAtlasBackendIntegrationTest`, `3` `Phase4CEndToEndIntegrationTest`, `2` `Phase4CFailureHandlingTest`, `6` `JavaSourceParserTest`, `6` `ZipSecurityValidatorTest`).
  - Python (`& "C:\Users\satya\OneDrive\Desktop\CodeAtlas\python-service\.venv\Scripts\python.exe" -m pytest "C:\Users\satya\OneDrive\Desktop\CodeAtlas\python-service\tests" -v`): **36/36 passed**.
- Remaining issues / notes: Maven compilation targets Java 17 (`--release 17`) running under local JDK 23 because Temurin JDK 17 from the original machine is not installed at the old `D:` path; no frontend work started.
- **Stopped at Phase 4C gate** awaiting user approval before starting Phase 5.

### 2026-11-30 — Phase 4D Complete Backend Workflow Verification Completed
- Audited all public & internal contracts, SQLite persistence, security controls, and error handlers:
  - Added `CorsConfig.java` & `codeatlas.cors.allowed-origins` (`http://localhost:5173,http://127.0.0.1:5173`) for frontend readiness.
  - Updated `GlobalExceptionHandler.java` so Spring MVC missing parameters (`400`), type mismatches (`400`), invalid multipart requests (`400`), unsupported media types (`415`), unsupported HTTP methods (`405`), and unknown routes (`404`) return consistent `ApiErrorResponse` JSON instead of `500`.
  - Added `focusNodeId` + `depth` (`0..3`) neighborhood filtering (delegating to FastAPI `/internal/filter` via `PythonAnalysisClient.filterGraph`) and `language`/`nodeKind`/`edgeKind` query validation in `GraphController.java` and `GraphPersistenceService.java`.
- Added `Phase4DVerificationIntegrationTest.java` verifying end-to-end Spring Boot + live FastAPI Uvicorn parity against `expected-graph.json` and `expected-analysis.json` for `java-sample-mini`, `python-sample-mini`, and `mixed-polyglot-mini`, multi-run history + latest-completed run fallback + cascade delete, JSON/CSV report exports, CORS, non-execution of untrusted Python/build files, and all security/malformed/error negative cases.
- Updated `API_DOCUMENTATION.md`, `README.md`, `TESTING_STRATEGY.md`, and `PROGRESS.md`.
- Final verification results:
  - Maven (`mvn -o test`): **29/29 passed** (`PythonAnalysisClientTest`: 4, `CodeAtlasBackendIntegrationTest`: 5, `Phase4CEndToEndIntegrationTest`: 3, `Phase4CFailureHandlingTest`: 2, `Phase4DVerificationIntegrationTest`: 3, `JavaSourceParserTest`: 6, `ZipSecurityValidatorTest`: 6).
  - Python (`pytest -v`): **36/36 passed**.
  - Shared Schema (`unittest`): **10/10 passed**.
- **Stopped at Phase 4D gate** — complete backend verified and ready for Phase 5 frontend integration.

### 2026-11-30 — Phase 5A Frontend Foundation & Design System Completed
- Configured portable Node.js `v24.11.1` / `npm 11.6.2` inside `.tools/node-v24.11.1-win-x64` (gitignored) and scaffolded `frontend/` (`React 18.3.1`, `TypeScript 5.7.2`, `Vite 6.0.11`, `Tailwind CSS 3.4.17`, `React Router 6.28.2`, `Axios 1.7.9`, `Lucide React 0.475.0`, `Cytoscape 3.30.2`).
- Implemented Dark Editorial Tech design tokens (`src/styles/tokens.css`, `tailwind.config.ts`) using Midnight (`#101522`), Deep Navy (`#192235`), Slate (`#29364B`), Electric Blue (`#528BFF`), Soft Violet (`#9878FF`), Cyan (`#54D6D0`), Off White (`#E9EDF5`), Muted Grey (`#8793A8`), Warning Amber (`#F2B45C`), and Space Grotesk / Inter / JetBrains Mono typography.
- Created geometric connected-node `CodeAtlasLogo`, reusable UI primitives (`Button`, `Input`, `SearchInput`, `Select`, `FilterGroup`, `FilterBar`, `Card`, `Badge`, `StatusIndicator`, `Table`, `Tooltip`, `Modal`, `ToastProvider`, `Spinner`, `LoadingState`, `EmptyState`, `ErrorState`, `Skeleton`), responsive `AppShell` (`Sidebar`, `Header` with breadcrumbs & backend health probe, `PageContainer`), 8 navigation routes with placeholders, strict TypeScript API contracts (`src/types/api.ts`), and centralized `apiClient.ts` (`VITE_API_BASE_URL`).
- Verified `npm run typecheck` (`tsc -b --noEmit` — 0 errors), `npm run build` (`vite build` — `dist/` bundle generated cleanly), and Vite dev server (`http://127.0.0.1:5173/` returning HTTP `200`).
- **Stopped at Phase 5A gate** awaiting user instructions before building Phase 5B dashboard/graph pages.

### 2026-11-30 — Phase 5B Complete Frontend Application & Backend Integration Completed
- Implemented shared frontend workspace state & API extensions:
  - `frontend/src/context/WorkspaceContext.tsx` + updated `App.tsx` & `Header.tsx`: active project/run selection persisted in `localStorage`, live project/run switching, delete/upload state synchronization.
  - `frontend/src/services/apiClient.ts`: added `projectsApi.getRun(...)` and `analysisApi.downloadReport(...)` with `Content-Disposition` filename extraction and JSON error-blob normalization.
- Implemented all 8 interactive dashboard & visualization pages (and removed `PagePlaceholder.tsx`):
  - `OverviewPage.tsx`: repository counts, language composition bar, active entity/edge/cycle KPIs, recent repository directory, and onboarding empty state.
  - `ProjectsPage.tsx` & `components/projects/UploadProjectCard.tsx`: drag-and-drop & file-picker `.zip` uploader (`25 MB` & `.zip` validation), upload progress indicator, search/language/sort filters, project metrics/diagnostics panel, clickable run history, and modal delete confirmation.
  - `ArchitectureMapPage.tsx`, `components/graph/CytoscapeGraphCanvas.tsx`, & `components/graph/NodeInspectorPanel.tsx`: interactive Cytoscape.js graph canvas (`cose`, `breadthfirst`, `grid`, `circle` layouts; zoom/fit/relayout controls; node/edge visual encoding), search & filter controls (`language`, `granularity`, `nodeKind`, `edgeKind`, `focusNodeId`, `depth`), cycle cluster highlight + jump strip, impact overlay mode, and right-hand incoming/outgoing edge inspector.
  - `DependencyAnalysisPage.tsx`: summary KPIs, Tarjan SCC circular dependency cards with map jump action, sortable dependency edge table with fan-in/fan-out counts and source-line evidence.
  - `ChangeImpactPage.tsx`: searchable Target Explorer, hop depth (`1..6`), traversed edge toggles, *"Potential Impact Set"* static disclaimer banner, direct vs. indirect tier filters, expandable dependency path evidence, and *"Highlight in Architecture Map"* integration.
  - `CodeMetricsPage.tsx`: coupling KPIs, real language / node-kind / edge-kind distribution charts, cycle-member filter toggle, and sortable `node_metrics` fan-in/fan-out table.
  - `ReportsPage.tsx`: project & run selectors, JSON report preview (`Summary`, `Nodes & Edges`, `Raw JSON` with clipboard copy), and live JSON/CSV file downloads.
  - `SettingsPage.tsx`: gateway/timeout configuration, live `/health` probes, and Dark Editorial Tech palette & font swatches.
- Installed Vitest & React Testing Library (`vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`) and added 5 test suites (`20` tests) under `frontend/src/test/`:
  - `apiClient.test.ts` (5 tests), `routingAndEmptyStates.test.tsx` (9 tests), `projectsPage.test.tsx` (2 tests), `architectureAndImpact.test.tsx` (2 tests), `metricsAndReports.test.tsx` (2 tests).
- Verified full-stack E2E workflow in a live Chromium browser against FastAPI (`127.0.0.1:8001`), Spring Boot (`localhost:8080`), and Vite (`127.0.0.1:5173`): empty state, sequential upload & analysis of `java-sample-mini` (`26` nodes / `41` edges / `1` cycle), `python-sample-mini` (`22` nodes / `35` edges / `1` cycle), and `mixed-polyglot-mini` (`32` nodes / `50` edges / `2` cycles), interactive graph & inspector, dependencies, change impact overlay, code metrics, JSON/CSV report exports, settings telemetry, and live `DELETE /api/projects/{id}` persistence (`0` console/page/HTTP errors).
- Post-edit final verification results:
  - Frontend typecheck (`npm run typecheck`): **0 errors**.
  - Frontend Vitest (`npm test`): **5/5 files, 20/20 tests passed**.
  - Frontend build (`npm run build`): **`vite build` succeeded (`dist/index.html`, CSS/JS bundles generated)**.
  - Java Maven (`mvn -o test`): **29/29 tests passed**.
  - Python (`pytest -v`): **36/36 tests passed**.
  - Shared schema (`unittest`): **10/10 tests passed**.

### 2026-11-30 — Phase 6 Final System Verification on Current Machine Completed
- Confirmed active project root: `C:\Users\satya\OneDrive\Desktop\CodeAtlas` with all required modules (`frontend/`, `java-backend/`, `python-service/`, `shared/graph-schema/`, `sample-repositories/`, `docs/`, `tests/`, and specification/architecture documents).
- Verified prerequisites on current Windows 11 host: Java `23` (`C:\Program Files\Java\jdk-23`), Apache Maven `3.9.9` (`.tools\apache-maven-3.9.9`), Python `3.14.10` (`python-service\.venv`), Node.js `v24.11.1` & npm `11.6.2` (`.tools\node-v24.11.1-win-x64`).
- Re-executed all 6 automated verification suites on this machine:
  - `npm run typecheck` (`tsc -b --noEmit`): **0 errors**.
  - `npm test` (`vitest run`): **5/5 files, 20/20 tests passed**.
  - `npm run build` (`tsc -b && vite build`): **Built cleanly (`dist/index.html`, `dist/assets/index-BaaIWAhc.css`, `dist/assets/index-5c9VBC4E.js`)**.
  - `mvn.cmd -o -f java-backend\pom.xml test`: **29/29 tests passed**.
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **36/36 tests passed**.
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared/graph-schema/tests -v`: **10/10 tests passed**.
- Verified full-stack startup via documented commands (`uvicorn app.main:app --host 127.0.0.1 --port 8001`, `mvn.cmd -f pom.xml spring-boot:run`, `npm run dev -- --host 127.0.0.1 --port 5173`), live `/health` probes (`FastAPI UP`, `Spring Boot UP`, `database UP`, `python_service UP`), and automatic SQLite initialization (`java-backend\data\codeatlas.db` tables `projects`, `analysis_runs`, `nodes`, `edges`, `metrics`).
- Verified live E2E sample workflows (`java-sample-mini`: `26` nodes / `41` edges / `1` cycle; `python-sample-mini`: `22` nodes / `35` edges / `1` cycle; `mixed-polyglot-mini`: `32` nodes / `50` edges / `2` cycles), `/graph`, `/metrics`, `/impact`, JSON/CSV report exports, duplicate project name isolation, and cascade project deletion (`404` after delete).
- Verified live security & reliability controls: Zip Slip (`400 ZIP_SLIP_DETECTED`), malformed ZIP (`400 MALFORMED_ZIP`), entry cap `>5000` (`413 TOO_MANY_ZIP_ENTRIES`), duplicate entry (`400 DUPLICATE_ZIP_ENTRY`), partial syntax errors (`201` with structured diagnostic warning), all-malformed source (`422 PYTHON_ANALYSIS_REJECTED`), sanitized `404` (`NOT_FOUND` without stack traces/local paths), `0` leftover workspace directories, and verified non-execution of uploaded Python code.
- Operational note resolved: documented exact `$env:JAVA_HOME` and portable `.tools\node-v24.11.1-win-x64` PATH steps in `README.md` (since `mvn`/`node`/`npm` are local to `.tools\` rather than system PATH), and verified online resolution cached `spring-boot:run` plugin dependencies so Spring Boot launches directly via Maven.

### 2026-11-30 — Phase 7A Quality, UX & Reliability Polish Completed
- Fixed accessibility, responsive behavior, console warnings, and error recovery across the UI & backend:
  - `frontend/src/App.tsx` & `frontend/src/test/fixtures.tsx`: enabled React Router `v7_startTransition` and `v7_relativeSplatPath` future flags, eliminating console warnings.
  - `frontend/src/components/layout/Sidebar.tsx` & `Header.tsx`: removed stale `Phase 5A` label (`Schema v1.0.0 · Ready`), added `Escape`-key closing + `role="dialog" aria-modal="true"` on mobile drawer, and made the active project switcher accessible on mobile/tablet viewports.
  - `frontend/src/components/ui/Button.tsx` & `components/projects/UploadProjectCard.tsx`: added consistent `focus-visible` keyboard focus rings and keyboard-activatable (`Enter`/`Space`) ZIP dropzone semantics.
  - `frontend/src/components/graph/CytoscapeGraphCanvas.tsx`: added `ResizeObserver` so collapsing/resizing automatically resizes Cytoscape, responsive height (`h-[400px] sm:h-[480px] lg:h-[560px]`), and `Escape` key selection clearing.
  - `frontend/src/pages/OverviewPage.tsx`, `ArchitectureMapPage.tsx`, `DependencyAnalysisPage.tsx`, `ChangeImpactPage.tsx`: surfaced non-silent error banners with `Retry` buttons (`OverviewPage` active metrics, `ArchitectureMapPage` graph + impact overlay, `DependencyAnalysisPage` graph/metrics), added `aria-sort` attributes on sortable columns, and tightened `ChangeImpactPage` table cell padding/wrapping.
  - `frontend/vitest.config.ts`: configured `fileParallelism: false` to prevent Windows JSDOM worker contention.
  - `java-backend/src/main/java/com/codeatlas/service/ProjectService.java`: guarded `listProjects` pagination offset calculation against `int` overflow on large `page` values.
  - Added `frontend/src/test/phase7aRegression.test.tsx` (3 tests) and overflow pagination assertion in `CodeAtlasBackendIntegrationTest.java`.

### 2026-11-30 — Phase 7B Production & Deployment Preparation Completed
- Optimized & hardened frontend, Spring Boot, and FastAPI configurations for production:
  - `frontend/vite.config.ts`: added `manualChunks` vendor splitting (`react-vendor`, `graph-vendor`, `ui-vendor`), removing `vite build` >500 kB chunk warnings cleanly (`sourcemap: false`, strict `preview` port `4173`).
  - `java-backend/src/main/resources/application.properties` & `application-prod.properties`: added `prod` Spring profile (`server.shutdown=graceful`, `server.forward-headers-strategy=framework`, HTTP compression, `whitelabel.enabled=false`, explicit `CORS_ALLOWED_ORIGINS` including Vite preview `:4173` by default).
  - `python-service/app/config.py`, `main.py`, & `tests/test_fastapi_service.py`: added `ENABLE_API_DOCS` (`enable_api_docs`) toggle to hide `/docs`, `/redoc`, and `/openapi.json` in hardened internal deployments + regression test.
  - Environment templates & secrets hygiene: updated root `.env.example`, created `frontend/.env.example` & `python-service/.env.example`, and tightened `.gitignore` (`.env.*`, `!.env.example`, `*.pem`, `*.key`).
  - Documentation & Docker note: created `docs/deployment.md` and updated `README.md` & `PROGRESS.md`; omitted Dockerfiles/Compose intentionally because `docker` is unavailable on this host to build/test them.
- Final post-edit verification suite results:
  - Frontend typecheck (`npm run typecheck`): **0 errors**.
  - Frontend Vitest (`npm test`): **6/6 files, 23/23 tests passed**.
  - Frontend production build (`npm run build`): **Built cleanly (`react-vendor`, `graph-vendor`, `ui-vendor`, app bundles all <500 kB)**.
  - Java Maven (`mvn.cmd -o test`): **29/29 tests passed**.
  - Python (`pytest -v`): **37/37 tests passed**.
  - Shared schema (`unittest discover`): **10/10 tests passed**.
  - Live production-preview browser E2E (`vite preview` on `:4173` + Spring Boot `prod` profile on `:8080` + hardened FastAPI `ENABLE_API_DOCS=false` on `:8001`): verified all 8 pages, all 3 sample repositories (`java-sample-mini`, `python-sample-mini`, `mixed-polyglot-mini`), interactive Cytoscape graph + filters, dependency cycles, change impact overlay, code metrics, JSON/CSV exports, mobile drawer, project deletion, `0` console errors, and `0` HTTP `>= 400` errors.

### 2026-11-30 — Phase 8A Audit Defect Resolution: INT-1 Completed
- Resolved audit finding **`INT-1`** (Metrics & Dependency Analysis Edge-Kind Node-Granularity Bug):
  - `java-backend/src/main/java/com/codeatlas/service/GraphPersistenceService.java`: replaced hardcoded `List.of("file")` in `getMetrics(...)` with canonical `METRIC_NODE_KINDS_BY_EDGE_KIND` lookup (`depends_on` -> `file`; `imports` -> `file`, `package`, `class`, `interface`, `function`; `inherits` -> `class`, `interface`; `implements` -> `class`, `interface`; `calls` -> `function`, `method`) and added `INVALID_EDGE_KIND` (`400 BadRequestException`) validation for non-coupling edge kinds (e.g., `contains`). Preserved SQLite fast-path parity for `depends_on`.
  - `python-service/app/graph/metrics.py`, `python-service/app/graph/__init__.py`, `python-service/app/api/schemas.py`, & `python-service/app/services/analysis_service.py`: added `EDGE_KIND_DEFAULT_NODE_KINDS` and `default_node_kinds_for_edge_kind(...)`; updated `compute_metrics`, `MetricsRequest.node_kinds` (`default=None`), `run_analysis`, `run_metrics`, and `run_report` so omitted `node_kinds` resolves automatically per `edge_kind` while explicit `node_kinds` overrides (`("file",)` or `None`) keep exact compatibility.
  - `frontend/src/utils/formatters.ts`, `frontend/src/pages/CodeMetricsPage.tsx`, & `frontend/src/pages/DependencyAnalysisPage.tsx`: added shared `getEdgeKindGranularityMeta(...)` helper, displayed active entity granularity labels across Edge Basis options/KPIs/tables/SCC headers/empty states without hiding zero values, and reset stale `kindFilter` when switching `edgeKind` on `CodeMetricsPage`.
  - Added regression tests across all three layers:
    - Java (`java-backend/src/test/java/com/codeatlas/integration/Phase4DVerificationIntegrationTest.java`): `verifiesMetricsAndCyclesAcrossAllEdgeKindsAndZeroMatchEdgeCases`.
    - Python (`python-service/tests/test_graph_engine.py`, `python-service/tests/test_fastapi_service.py`): `test_compute_metrics_default_node_kinds_across_all_dependency_edge_kinds` and `test_internal_metrics_defaults_node_kinds_by_edge_kind_and_handles_cycles`.
    - Frontend (`frontend/src/test/metricsAndReports.test.tsx`): verified `CodeMetricsPage` edge-basis switching + `kindFilter` reset + empty state and `DependencyAnalysisPage` edge-kind KPI/granularity labels + empty state.
- Post-edit verification results:
  - `npm run typecheck` (`tsc -b --noEmit` in `frontend`): **0 errors** (exit `0`).
  - `npm test` (`vitest run` in `frontend`): **6/6 files, 25/25 tests passed** (`16.47s`, exit `0`).
  - `npm run build` (`tsc -b && vite build` in `frontend`): **Built cleanly (`1690 modules transformed` in `6.60s`)** (exit `0`).
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **39/39 tests passed** (`6.40s`, exit `0`).
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v`: **10/10 tests passed** (`0.249s`, exit `0`).
  - `mvn.cmd -o -f java-backend\pom.xml test`: **30/30 tests passed (`Failures: 0, Errors: 0, Skipped: 0`, `27.184 s`)** (exit `0`).

### 2026-11-30 — Phase 8B (FE-1) & Phase 8C (PY-1) Completed
- **Phase 8B — `FE-1` (Stale Architecture Selection Reset):**
  - `frontend/src/pages/ArchitectureMapPage.tsx`: added render-phase workspace project scoping (`scopedProjectId !== activeProjectId`) to synchronously clear `selectedNodeId`, `selectedEdge`, `nodeDetail`, `loadingDetail`, `detailError`, `focusNodeId`, `impactOverlay`, `impactError`, `graphData`, `graphError`, and `metricsData` before any fetch effect fires; guarded fetches with `isProjectCompleted` (`activeProject.project_id === activeProjectId && status === 'COMPLETED'`); and distinguished URL deep-link `?projectId` navigation from manual workspace switches so stale URL params (`projectId`, `nodeId`, `impactNodeId`, `maxHops`, `focusCycles`) are cleared cleanly without bouncing `activeProjectId` back or sending 404 requests for the old project's node.
  - Added Vitest regressions in `frontend/src/test/architectureAndImpact.test.tsx` covering project switch resets (`Header` switcher -> `ArchitectureMapPage`) and direct `/architecture?projectId=...&nodeId=...` deep-linking.
- **Phase 8C — `PY-1` (Configurable Python Impact Hop Limit):**
  - `python-service/app/api/schemas.py` & `python-service/app/services/analysis_service.py`: removed hardcoded `le=20` from `ImpactRequest.max_hops` and `ReportRequest.max_hops` (keeping `ge=0` and `None` support for unlimited traversal), added shared `_validate_max_hops(...)` enforcing `max(0, get_settings().max_impact_hops)` dynamically at runtime in `run_impact` and `run_report` (when `target_node_id` is supplied), returning HTTP `400 BAD_REQUEST` for out-of-range positive hop counts and `422 VALIDATION_ERROR` for negative values.
  - Added pytest regression `test_internal_impact_honors_max_impact_hops_config_and_boundaries` in `python-service/tests/test_fastapi_service.py` covering default limit (`6`), lower runtime limit (`2`), higher runtime limits (`10` and `25`, verifying removal of the old `le=20` cap), negative inputs (`-1`), and `None`.
- Post-edit verification results:
  - `npm run typecheck` (`tsc -b --noEmit` in `frontend`): **0 errors** (exit `0`).
  - `npm test` (`vitest run` in `frontend`): **6/6 files, 27/27 tests passed** (`26.37s`, exit `0`).
  - `npm run build` (`tsc -b && vite build` in `frontend`): **Built cleanly (`1690 modules transformed` in `15.95s`)** (exit `0`).
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **40/40 tests passed** (`11.52s`, exit `0`).
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v`: **10/10 tests passed** (`0.217s`, exit `0`).
  - `mvn.cmd -o -f java-backend\pom.xml test`: **30/30 tests passed (`Failures: 0, Errors: 0, Skipped: 0`, `23.902 s`)** (exit `0`).

### 2026-11-30 — Phase 8D Audit Defect Resolution: SEC-1 Completed (Phase 8 Audit Defect & Security Hardening Complete)
- Resolved audit finding **`SEC-1`** (Internal Python API Security Hardening — final Phase 8 task before Phase 9 parser accuracy work):
  - `python-service/app/config.py`, `app/main.py`, & `app/api/routes.py`: added `internal_api_token` (`INTERNAL_API_TOKEN`, default `""`), `allow_workspace_path` (`ALLOW_WORKSPACE_PATH`, default `false`), and `allowed_workspace_root` (`ALLOWED_WORKSPACE_ROOT`, default `None`); mounted all `/internal/*` routes on `internal_router` protected by `require_internal_token` (`hmac.compare_digest` over `X-Internal-Token` returning sanitized `401 UNAUTHORIZED` when configured) while keeping `GET /health` public; added `401 UNAUTHORIZED` and `403 FORBIDDEN` error-code mappings in `http_exception_handler`; retained `127.0.0.1:8001` default loopback binding.
  - `python-service/app/services/analysis_service.py`: added `_resolve_confined_workspace_root(...)` enforcing `allow_workspace_path=True`, a configured existing `allowed_workspace_root` directory, explicit `..` rejection, `Path.resolve()` + `is_relative_to(...)` root confinement, and symlink-skipping during directory walk, returning sanitized `403 FORBIDDEN` / `400 BAD_REQUEST` errors while keeping Spring Boot's primary inline `python_files` flow completely unaffected.
  - `java-backend/src/main/java/com/codeatlas/config/CodeAtlasProperties.java`, `client/python/PythonAnalysisClient.java`, & `src/main/resources/application.properties`: added `codeatlas.python-service.internal-token=${INTERNAL_API_TOKEN:}` and automatically attach `X-Internal-Token` on `/internal/*` calls (`analysisClient`) when non-blank, omitting it when blank and keeping `/health` (`healthClient`) header-free.
  - `.env.example`, `python-service/.env.example`, & `docs/deployment.md`: documented `INTERNAL_API_TOKEN`, `ALLOW_WORKSPACE_PATH=false`, `ALLOWED_WORKSPACE_ROOT`, and `127.0.0.1:8001` hardening guidance.
  - Added regression tests across Python & Java:
    - Python (`python-service/tests/test_fastapi_service.py`): added `test_internal_routes_enforce_x_internal_token_while_health_stays_public` and `test_workspace_path_disabled_by_default_and_strictly_confined_to_allowed_root`; updated existing workspace tests to scope `allow_workspace_path=True` explicitly with root confinement.
    - Java (`java-backend/src/test/java/com/codeatlas/client/python/PythonAnalysisClientTest.java`): added `sendsInternalTokenHeaderOnlyWhenConfiguredAndOmitsWhenBlank`.
- Post-edit verification results:
  - `npm run typecheck` (`tsc -b --noEmit` in `frontend`): **0 errors** (exit `0`).
  - `npm test` (`vitest run` in `frontend`): **6/6 files, 27/27 tests passed** (`22.18s`, exit `0`).
  - `npm run build` (`tsc -b && vite build` in `frontend`): **Built cleanly (`1690 modules transformed` in `6.42s`)** (exit `0`).
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **42/42 tests passed** (`6.14s`, exit `0`).
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v`: **10/10 tests passed** (`0.219s`, exit `0`).
  - `mvn.cmd -o -f java-backend\pom.xml test`: **31/31 tests passed (`Failures: 0, Errors: 0, Skipped: 0`, `32.570 s`)** (exit `0`).

### 2026-11-30 — Phase 9A Analysis Accuracy & Completeness: ACC-1 Completed
- Resolved audit finding **`ACC-1`** (JavaParser support for `enum`, `record`, `@interface`, and `static` imports):
  - `java-backend/src/main/java/com/codeatlas/parser/java/JavaSourceParser.java` & `JavaSymbolIndex.java`: broadened Pass 1 indexing from `ClassOrInterfaceDeclaration` to all `TypeDeclaration<?>` subclasses without modifying `graph.v1.schema.json`:
    - `EnumDeclaration` -> `kind="class"` (`metadata.declaration_kind="enum"`), `implements` targets indexed, constructors/methods indexed as `"method"`.
    - `RecordDeclaration` -> `kind="class"` (`metadata.declaration_kind="record"`), `implements` targets indexed, `CompactConstructorDeclaration`, `ConstructorDeclaration`, and `MethodDeclaration` indexed as `"method"`.
    - `AnnotationDeclaration` -> `kind="interface"` (`metadata.declaration_kind="annotation"`), `AnnotationMemberDeclaration` indexed as 0-arg `"method"`.
    - Generalized `nestedTypeName(TypeDeclaration<?>)`, `resolveEnclosingContainerId`, and `resolveTypeName(...)` (handling nested types across all declaration kinds and explicit `import static Outer.Inner;`). Preserved existing `ClassOrInterfaceDeclaration` metadata keys untouched for exact `java-sample-mini` / `mixed-polyglot-mini` parity.
  - `java-backend/src/main/java/com/codeatlas/parser/java/JavaRelationshipExtractor.java`: updated Pass 2 to extract `implements` edges on `EnumDeclaration`/`RecordDeclaration` via `NodeWithImplements<?>`, call expressions inside `CompactConstructorDeclaration`, unqualified `import static` / wildcard `import static` calls and type-scoped static calls (`NameExpr` fallback), and `import static com.pkg.Owner.member` / `import static com.pkg.Owner.*` `imports` edges targeting the owning intra-repo type cleanly (eliminating false `EXTERNAL_IMPORT` warnings and avoiding wildcard explosion).
  - `java-backend/README.md`: documented expanded `JavaSourceParser` support and explicit static boundaries (anonymous enum-constant class bodies, annotation attribute usages without `import`, and runtime reflection are not fabricated).
  - Added regression tests:
    - Unit (`JavaSourceParserTest.java`): `extractsEnumRecordAnnotationDeclarationsAndStaticImportsWithoutFalseDiagnostics` (verifying `enum`, `record` with compact constructor, `@interface`, `import static`, zero false wildcard edges, zero false `EXTERNAL_IMPORT` diagnostics).
    - Integration (`Phase4DVerificationIntegrationTest.java`): `uploadsJava17RepoWithEnumRecordAnnotationAndStaticImportsAndVerifiesSchemaAndDependsOn` (full ZIP -> JavaParser -> `GraphSchemaValidator` -> FastAPI normalizer `depends_on` -> SQLite -> `implements` metrics verification).
- Post-edit verification results:
  - `npm run typecheck` (`tsc -b --noEmit` in `frontend`): **0 errors** (exit `0`).
  - `npm test` (`vitest run` in `frontend`): **6/6 files, 27/27 tests passed** (`16.28s`, exit `0`).
  - `npm run build` (`tsc -b && vite build` in `frontend`): **Built cleanly (`1690 modules transformed` in `6.25s`)** (exit `0`).
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **42/42 tests passed** (`9.99s`, exit `0`).
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v`: **10/10 tests passed** (`0.303s`, exit `0`).
  - `mvn.cmd -o -f java-backend\pom.xml test`: **33/33 tests passed (`Failures: 0, Errors: 0, Skipped: 0`, `31.101 s`)** (exit `0`).

### 2026-11-30 — Phase 9B Analysis Accuracy & Completeness: ACC-2 Completed (Final Phase 9 Task)
- Resolved audit finding **`ACC-2`** (Python PEP 420 namespace package resolution and Python graph relationship validation — completing Phase 9 without modifying `shared/graph-schema/graph.v1.schema.json`, REST routes, SQLite schema, or frontend UI):
  - `python-service/app/parsers/python_ast_parser.py`:
    - Added `_is_valid_package_segment` and updated `_resolve_module_identity` so ancestor directories without `__init__.py` continue resolving as PEP 420 namespace packages while stopping cleanly at the workspace root, ignored directories (`IGNORED_DIRS`), Python keywords, non-identifier directory names (e.g., `py-worker/`, `my-repo/`), and standard PEP 517/621 `src/` containers lacking `__init__.py`; standalone root/wrapped scripts fall back cleanly to `([], stem, False)`.
    - Updated `_ensure_package_chain` to preserve exact `__init__.py` file coordinates and `contains` evidence when `__init__.py` exists, and emit virtual PEP 420 namespace `package` nodes (`file_path=None`, `start_line=None`, `end_line=None`, `metadata={"namespace_package": True}`) with `evidence_file=None, evidence_line=None` on `contains` edges when `__init__.py` is absent (compliant with `validator.py` `SOURCE_BOUND_NODE_KINDS`).
    - Updated `_extract_imports` so `import a.b.c` records dotted bindings and recognizes namespace packages in `index.packages_by_dotted` without false `EXTERNAL_IMPORT` classification, and `from namespace_pkg import submodule` / relative imports (`from . import ...`, `from ..shared import ...`) resolve intra-repo submodules and sub-packages cleanly while marking `from namespace_pkg import *` or missing submodules as `UNRESOLVED_IMPORT` without fabricating edges.
    - Updated `_resolve_call` to support multi-segment `ast.Attribute` calls (e.g. `services.billing.invoice.generate_invoice(...)`) via full dotted receiver lookup (`rsplit(".", 1)` against `bindings`).
  - `python-service/README.md`: documented PEP 420 namespace package resolution (`namespace_package=true`), `src/` and non-identifier wrapper directory handling, and explicit static boundaries (`importlib.import_module`, dynamic `__import__`, runtime `sys.path` mutation, `exec`/`eval`).
  - Added regression tests:
    - Unit (`python-service/tests/test_python_ast_parser.py`): `test_resolves_pep420_namespace_packages_src_layout_relative_imports_and_wrapper_dirs`.
    - Service (`python-service/tests/test_fastapi_service.py`): `test_internal_analyze_pep420_namespace_packages_derives_depends_on_cycles_and_metrics`.
    - End-to-end integration (`java-backend/src/test/java/com/codeatlas/integration/Phase4DVerificationIntegrationTest.java`): `uploadsPythonPep420NamespaceZipAndVerifiesDependsOnCyclesMetricsAndZeroFalseWarnings`.
- Post-edit verification results (Phase 9 complete; Phase 10 E2E and Phase 11 evaluation not started):
  - `npm run typecheck` (`tsc -b --noEmit` in `frontend`): **0 errors** (exit `0`).
  - `npm test` (`vitest run` in `frontend`): **6/6 files, 27/27 tests passed** (`19.98s`, exit `0`).
  - `npm run build` (`tsc -b && vite build` in `frontend`): **Built cleanly (`1690 modules transformed` in `6.18s`)** (exit `0`).
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **44/44 tests passed** (`5.82s`, exit `0`).
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v`: **10/10 tests passed** (`0.228s`, exit `0`).
  - `mvn.cmd -o -f java-backend\pom.xml test`: **34/34 tests passed (`Failures: 0, Errors: 0, Skipped: 0`, `26.420 s`)** (exit `0`).

### 2026-11-30 — Phase 10 Automated Browser End-to-End Testing (`NFR-3`) Completed
- Implemented and verified automated real-browser end-to-end test suite using **Playwright Test** (`@playwright/test ^1.52.0`) under `tests/e2e/`:
  - **Framework & Browser Channel:** Configured in `tests/e2e/playwright.config.ts` and `tests/e2e/package.json` using the locally installed Google Chrome channel (`chrome`, falling back to `msedge` if Chrome is absent), single-worker serial execution, `trace: 'retain-on-failure'`, and `screenshot: 'only-on-failure'`. Added `test:e2e` script to both `tests/e2e/package.json` and `frontend/package.json` (`npm --prefix ../tests/e2e run test:e2e`), and updated `.gitignore` for `tests/**/node_modules/`, `tests/e2e/.e2e-runtime/`, and `tests/e2e/blob-report/`.
  - **Isolated Live Stack Orchestration (`tests/e2e/support/e2eHarness.mjs`, `globalSetup.mjs`, `globalTeardown.mjs`):**
    - Spawns Python FastAPI (`uvicorn` on `127.0.0.1:18001` with `INTERNAL_API_TOKEN`, `ENABLE_API_DOCS=false`, `ALLOW_WORKSPACE_PATH=false`), Spring Boot Java backend (`spring-boot:run -o` or packaged JAR on `127.0.0.1:18080` configured against `tests/e2e/.e2e-runtime/data/codeatlas-e2e.db` and isolated `workspaces/` temp dir), and Vite React frontend (`127.0.0.1:15173` with `VITE_API_BASE_URL=http://127.0.0.1:18080`), leaving developer `./data/codeatlas.db` untouched and tearing down all child process trees + `.e2e-runtime/` cleanly on exit.
    - Generates deterministic ZIP fixtures from `sample-repositories/` (`java-sample-mini.zip`, `python-sample-mini.zip`, `mixed-polyglot-mini.zip`), plus `zip-slip-evil.zip` (`../evil.java`) and `not-a-zip.txt`.
  - **Real UI Defects Uncovered & Fixed During Live E2E Execution:**
    - `frontend/src/pages/ChangeImpactPage.tsx`: Fixed stale `selectedNodeId` / `nodes` race condition when switching `activeProjectId` (previously fired a stale `GET /api/projects/{newId}/impact?nodeId={oldProjectNode}` returning HTTP 404 before node catalog reload); added synchronous `scopedProjectId !== activeProjectId` state reset, `isActiveProjectLoaded` guard, URL search-param reconciliation, and unit regression test in `frontend/src/test/architectureAndImpact.test.tsx`.
    - `frontend/index.html`: Added inline CodeAtlas SVG `<link rel="icon">` eliminating automatic `/favicon.ico` 404 console errors on browser boot.
    - `frontend/src/components/graph/CytoscapeGraphCanvas.tsx`: Added non-visual `data-node-count` and `data-edge-count` attributes on `[data-testid="cytoscape-canvas"]` for deterministic canvas population assertions alongside bounding-box verification.
  - **10 E2E Critical User Journeys Covered (`tests/e2e/codeatlas.e2e.spec.ts`):**
    1. Boot verification across all 8 routes (`/`, `/projects`, `/architecture`, `/dependencies`, `/impact`, `/metrics`, `/reports`, `/settings`) + Settings live backend health telemetry (`UP`) with zero uncaught `pageerror`, zero console errors, and zero HTTP `>= 400` responses.
    2. Java repository ZIP upload (`java-sample-mini`) → `COMPLETED` → Architecture Map Cytoscape canvas render.
    3. Python repository ZIP upload (`python-sample-mini`) → `COMPLETED`.
    4. Mixed-language repository ZIP upload (`mixed-polyglot-mini`) → `COMPLETED` with Java & Python counts.
    5. Architecture Map node selection (`py-worker/worker/task_runner.py`), Node Inspector verification, graph filters (granularity, language, search), and `FE-1` cross-project switch without stale 404s.
    6. Dependency Analysis & Code Metrics `Edge Basis` switching across file (`depends_on`) and symbol (`calls`, `implements`) granularities (`INT-1`).
    7. Change Impact `Potential Impact Set` disclaimer, downstream dependents (`Identifiable.java` → 4 impacted components within 3 hops), and expandable `Dependency Path Evidence`.
    8. Reports JSON & CSV downloads verified non-empty and structurally valid on disk.
    9. Project deletion via confirmation modal (`Delete python-sample-mini`) and table/count removal.
    10. Invalid file-extension guard (`not-a-zip.txt`), server-side Zip Slip rejection (`zip-slip-evil.zip`), user-facing error banner, zero `pageerror`, and subsequent valid ZIP upload recovery.
- **Re-run Command (Playwright Browser E2E):**
  - `$env:Path = "$PWD\.tools\node-v24.11.1-win-x64;" + $env:Path; $env:JAVA_HOME = "C:\Program Files\Java\jdk-23"; npm --prefix tests/e2e run test:e2e`
- **Post-Final-Edit Verification Results (All 7 Checks Passed; Phase 11 evaluation benchmarks not started):**
  - **Playwright Browser E2E** (`npm --prefix tests/e2e run test:e2e`): **10/10 journeys passed** (`43.2s`, exit `0`).
  - `npm run typecheck` (`tsc -b --noEmit` in `frontend`): **0 errors** (exit `0`).
  - `npm test` (`vitest run` in `frontend`): **6/6 files, 28/28 tests passed** (`18.36s`, exit `0`).
  - `npm run build` (`tsc -b && vite build` in `frontend`): **Built cleanly (`1690 modules transformed` in `6.20s`)** (exit `0`).
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **44/44 tests passed** (`6.37s`, exit `0`).
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v`: **10/10 tests passed** (`0.219s`, exit `0`).
  - `mvn.cmd -o -f java-backend\pom.xml test`: **34/34 tests passed (`Failures: 0, Errors: 0, Skipped: 0`, `18.550 s`)** (exit `0`).

### 2026-11-30 — Phase 11 Experimental Evaluation, Performance & Scalability Benchmarking (`NFR-2` & `JB-1`) Completed
- Built and executed a reproducible evaluation and scaling benchmark harness against an isolated live FastAPI (`127.0.0.1:18101`) + Spring Boot (`127.0.0.1:18180`) + temporary SQLite stack (`Windows-11-10.0.26300-SP0 AMD64`, `12` logical cores, `7.71 GB` RAM, Oracle JDK `23`, Maven `3.9.9`, Python `3.14.10`, FastAPI `0.165.0`, NetworkX `3.7`, Node `v24.11.1`):
  - **Evaluation Artifacts & Benchmarks:**
    - [`tests/evaluation/run_evaluation.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/tests/evaluation/run_evaluation.py): Launches isolated services with `INTERNAL_API_TOKEN`, measures real Win32 process-tree RSS/Peak RSS (`java.exe` + `python.exe`), evaluates extraction, cycles, change impact, and synthetic `Small`/`Medium`/`Larger` polyglot scaling tiers (`3` repeats each after warmup), and writes raw JSON to [`tests/evaluation/results.json`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/tests/evaluation/results.json).
    - [`tests/evaluation/ground_truth.json`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/tests/evaluation/ground_truth.json) & curated multi-file benchmarks under `tests/evaluation/benchmarks/` (`java17-orders-bench`, `python-pep420-bench`, `cycle-suite-bench`, `acyclic-dag-mini`). External GitHub downloads were skipped for offline reproducibility (documented transparently with zero fabricated URLs/hashes).
    - [`docs/evaluation-plan.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/evaluation-plan.md): Populated all measured tables, honest FP/FN failure-mode analysis, `JB-1` synchronous processing assessment, reproduction command, and unpopulated usability protocol (`Pending live participant session`).
  - **Actual Measured Summary (`2026-11-30T16:29:56Z`):**
    - **Extraction Accuracy:** Combined `imports` **`0.9000`** P / `0.9000` R / `0.9000` F1 (`TP=18, FP=2, FN=2`); combined `depends_on` **`0.9200`** P / `0.9200` R / `0.9200` F1 (`TP=23, FP=2, FN=2`); `inherits`/`implements` **`1.0000`** across Java, Python, and Mixed; Python `calls` `1.0000` P / `0.8750` R / `0.9333` F1 (1 honest FN on unannotated local instance `rule.compute_total(...)`); Java & Mixed `calls` `1.0000`.
    - **Cycle Detection (Tarjan SCC across 6 cases / 8 SCCs including `depends_on`, `calls`, 3-node cycles, and diamond DAG):** `TP=8, FP=0, FN=0` (**`1.0000` P / R / F1**).
    - **Change-Impact Analysis (8 scenarios across 1..6 hops):** `TP=12, FP=1, FN=2` (**`0.9231` Precision / `0.8571` Recall / `0.8889` F1**), capturing `Class.forName` and `importlib` FNs plus dead-import FPs honestly.
    - **Scaling & Memory (`JB-1`):**
      - `Small` (`20` files, `94` nodes, `144` edges): mean `329.35 ms` (`max 384.83 ms`), combined peak RSS `274.54 MB` (`Java 198.64 + Python 75.90`), `0%` failures (`98.72%` headroom under `30,000 ms`).
      - `Medium` (`100` files, `462` nodes, `740` edges): mean `1,591.83 ms` (`max 1,708.93 ms`), combined peak RSS `282.46 MB` (`Java 202.38 + Python 80.08`), `0%` failures (`94.30%` headroom).
      - `Larger` (`300` files, `1,382` nodes, `2,230` edges): mean `3,442.83 ms` (`max 4,158.74 ms`), combined peak RSS `365.27 MB` (`Java 273.73 + Python 91.54`), `0%` failures (`86.14%` headroom).
      - Default `PYTHON_SERVICE_TIMEOUT_MS = 30000` retained without modification.
  - **Reproduction Command (Phase 11 Evaluation):**
    - `$env:JAVA_HOME = "C:\Program Files\Java\jdk-23"; .\python-service\.venv\Scripts\python.exe .\tests\evaluation\run_evaluation.py`
- **Post-Final-Edit Regression Verification (All 7 Checks Passed; Phase 12/13 report/slides not started):**
  - `npm run typecheck` (`tsc -b --noEmit` in `frontend`): **0 errors** (exit `0`).
  - `npm test` (`vitest run` in `frontend`): **6/6 files, 28/28 tests passed** (`63.46s`, exit `0`).
  - `npm run build` (`tsc -b && vite build` in `frontend`): **Built cleanly (`1690 modules transformed` in `19.46s`)** (exit `0`).
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **44/44 tests passed** (`12.36s`, exit `0`).
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v`: **10/10 tests passed** (`0.267s`, exit `0`).
  - `mvn.cmd -o -f java-backend\pom.xml test`: **34/34 tests passed (`Failures: 0, Errors: 0, Skipped: 0`, `34.323 s`)** (exit `0`).
  - **Playwright Browser E2E** (`npm --prefix tests/e2e run test:e2e`): **10/10 journeys passed** (`58.7s`, exit `0`).

### 2026-11-30 — Phase 12 Final Technical Documentation, Stale Path Cleanup, Genuine Screenshots & Hardened Production Verification (`DEP-1`) Completed
- **Stale Path & Status Reconciliation (`DEP-1`):**
  - Replaced stale `D:\college\7th sem\CodeAtlas` / old JDK references in `PROJECT_SPEC.md`, `java-backend/README.md`, `python-service/app/graph/README.md`, and `PROGRESS.md` top Status Summary header & table (marking Phases 0–12 `Completed` and Phase 13 Academic Report, Slides & Viva Prep `Not Started`, while preserving the prohibited-path example in `docs/api-contract.md` and historical Phase 0 origin note).
- **Technical Documentation Synchronized with Phases 8–11 (`INT-1`, `PY-1`, `SEC-1`, `ACC-1`, `ACC-2`, `NFR-2`, `NFR-3`):**
  - Updated `README.md`, `SYSTEM_ARCHITECTURE.md` (added Mermaid 3-tier component and upload/analysis sequence diagrams), `API_DOCUMENTATION.md`, `DATABASE_DESIGN.md` (added `edges.derived_from_json` matching `schema.sql`), `TESTING_STRATEGY.md`, `docs/architecture.md`, and `docs/viva-and-deliverables.md`.
- **User Manual, Testing Report & Demo ZIPs:**
  - Created [`docs/user-manual.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/user-manual.md) (prerequisites, local dev & hardened production startup, all 8 UI pages with embedded screenshots, exports, troubleshooting).
  - Created [`docs/final-testing-report.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/final-testing-report.md) (consolidated 7-layer test verification, production-preview checks, and Phase 11 accuracy/scaling summary).
  - Froze clean sample ZIP archives under [`sample-repositories/zips/`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/sample-repositories/zips/) (`java-sample-mini.zip`, `python-sample-mini.zip`, `mixed-polyglot-mini.zip`).
- **Hardened Production-Preview Verification & Genuine Screenshots (`docs/screenshots/`):**
  - Launched hardened FastAPI (`127.0.0.1:8001` with `ENABLE_API_DOCS=false`, `ALLOW_WORKSPACE_PATH=false`, `INTERNAL_API_TOKEN`), Spring Boot (`localhost:8080`, `SPRING_PROFILES_ACTIVE=prod`, matching `INTERNAL_API_TOKEN`, isolated temp SQLite DB), and Vite `preview` serving `frontend/dist/` (`127.0.0.1:4173`):
    - Verified `GET /docs` on FastAPI returned HTTP **`404`**.
    - Verified `POST /internal/analyze` without `X-Internal-Token` returned HTTP **`401`**.
    - Verified `GET /health` on Spring Boot returned HTTP **`200`** (`status: "UP"`, `database: "UP"`, `python_service: "UP"`).
  - Uploaded `java-sample-mini.zip` and `mixed-polyglot-mini.zip` through the production UI (`0` page errors) and captured 8 full-resolution (`1440×900`) dark-theme PNG screenshots into `docs/screenshots/`:
    - `01-overview.png`, `02-projects-upload.png`, `03-architecture-map-inspector.png`, `04-dependency-cycles.png`, `05-code-metrics-calls.png`, `06-change-impact.png`, `07-reports-export.png`, `08-settings-health.png`.
  - Verified all temporary `.prod-verify-tmp` state deleted and loopback ports `4173`, `8080`, `8001` cleanly released.
- **Post-Final-Edit Regression Verification (All 7 Checks Passed; Phase 13 Not Started):**
  - `npm run typecheck` (`tsc -b --noEmit` in `frontend`): **0 errors** (exit `0`).
  - `npm test` (`vitest run` in `frontend`): **6/6 files, 28/28 tests passed** (`22.46s`, exit `0`).
  - `npm run build` (`tsc -b && vite build` in `frontend`): **Built cleanly (`1690 modules transformed` in `8.67s`)** (exit `0`).
  - `python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v`: **44/44 tests passed** (`7.72s`, exit `0`).
  - `python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v`: **10/10 tests passed** (`0.229s`, exit `0`).
  - `mvn.cmd -o -f java-backend\pom.xml test`: **34/34 tests passed (`Failures: 0, Errors: 0, Skipped: 0`, `25.553 s`)** (exit `0`).
  - **Playwright Browser E2E** (`npm --prefix tests/e2e run test:e2e`): **10/10 journeys passed** (`1.0m`, exit `0`).

### 2026-11-30 — Phase 13 Final-Year Project Submission & Viva Preparation (Final Phase) Completed
- Produced complete submission and viva deliverables inside `docs/` without altering application source code, REST APIs, database schemas, or `graph.v1.schema.json`, and without fabricating team names, paper DOIs, or usability participant scores:
  - [`docs/final-project-report.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/final-project-report.md): Complete 7-chapter B.Tech CSE report covering Abstract, Motivation/Scope, Comparative Literature Table, Architecture + Mermaid Diagrams, Algorithms (`ZipSecurityValidator`, `ACC-1`, `ACC-2`, `INT-1`, Tarjan SCC, Reverse BFS `PY-1`, `SEC-1`), all 8 UI screenshots, verbatim Phase 11 & Phase 12 testing/evaluation tables, Honest Limitations, and Verified References.
  - [`docs/presentation-slides.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/presentation-slides.md): Concise 16-slide viva deck with screenshot/diagram callouts, speaker notes, and 4-member presentation split placeholders (`[Member 1..4]`).
  - [`docs/live-demo-script.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/live-demo-script.md): Timed 8–10 minute demonstration walkthrough covering hardened startup (`ENABLE_API_DOCS=false`, `ALLOW_WORKSPACE_PATH=false`, `INTERNAL_API_TOKEN`, `SPRING_PROFILES_ACTIVE=prod`, `vite preview`) using frozen ZIPs in [`sample-repositories/zips/`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/sample-repositories/zips/) plus fallback plan.
  - [`docs/viva-qa-guide.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/viva-qa-guide.md): 24 high-probability examiner Q&As grounded directly in implemented files, security controls, and measured metrics.
  - [`docs/final-completion-checklist.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/final-completion-checklist.md): End-to-end requirement (`MVP-1..8`, `NFR-1..3`, `INT-1`, `FE-1`, `PY-1`, `ACC-1..2`, `SEC-1`, `JB-1`, `DEP-1`) and Section 19 deliverable traceability matrix plus `[Manual Action Before Submission]` checklist.
- Synchronized [`docs/viva-and-deliverables.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/viva-and-deliverables.md), [`README.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/README.md), and `PROGRESS.md` (marking Phases 0–13 complete).

### 2026-12-01 — Targeted Audit Verification & Edge-Case Hardening (`INT-1`, `FE-1`, `PY-1`)
- **`INT-1` Edge-Kind Granularity & Cycle Alignment:**
  - Added `module` to canonical `imports` node-kind mappings in [`python-service/app/graph/metrics.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/app/graph/metrics.py), [`GraphPersistenceService.java`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/java-backend/src/main/java/com/codeatlas/service/GraphPersistenceService.java), [`frontend/src/utils/formatters.ts`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/frontend/src/utils/formatters.ts), and [`API_DOCUMENTATION.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/API_DOCUMENTATION.md); added `node_kinds` filtering to [`python-service/app/graph/cycles.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/app/graph/cycles.py) so `compute_metrics` evaluates SCC cycles strictly against intended node kinds; scoped `CodeMetricsPage` `Node Kind` options to `metrics.node_metrics`.
  - Added empty-graph, `module`-import, and `inherits`/`implements` regression coverage across `test_graph_engine.py`, `test_fastapi_service.py`, `Phase4DVerificationIntegrationTest.java` (`34/34` Maven tests passed), and `metricsAndReports.test.tsx`.
- **`FE-1` Stale Architecture Map State:**
  - Refined [`ArchitectureMapPage.tsx`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/frontend/src/pages/ArchitectureMapPage.tsx) so Header project switches also ignore/clear stale URL `?nodeId=` / `?impactNodeId=` parameters when `?projectId=` is absent, without extra graph reloads or reset loops.
  - Added Header-switch regression coverage (verifying single graph load and zero stale `/nodes` fetches) in [`architectureAndImpact.test.tsx`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/frontend/src/test/architectureAndImpact.test.tsx).
- **`PY-1` Configurable Impact Hop Validation:**
  - Verified runtime `get_settings().max_impact_hops` enforcement (`schemas.py` lower bound `ge=0`, `routes.py` `_active_settings`, `analysis_service.py` `_validate_max_hops`) and expanded [`test_fastapi_service.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/tests/test_fastapi_service.py) with `MAX_IMPACT_HOPS=0`, invalid env fallback, non-int `422`, and `create_app(Settings(max_impact_hops=4))` checks.
- **Verification Results:**
  - `npm.cmd run typecheck` (`tsc -b --noEmit`): `0` errors; `npm.cmd run build`: `1,690` modules built in `6.20s`.
  - `npm.cmd test` (`vitest run`): `6/6` files, `30/30` tests passed (`18.29s`).
  - `pytest python-service\tests -v`: `46/46` passed (`7.00s`).
  - `unittest discover -s shared\graph-schema\tests -v`: `10/10` passed (`0.212s`).
  - `mvn.cmd -o -f pom.xml test`: `34/34` passed (`22.692 s`, executed after `INT-1` Java changes; no Java behavior modified by `FE-1`/`PY-1`).
- **`ACC-1` Java AST Declaration Coverage (`enum`, `record`, `@interface`):**
  - Updated [`JavaSourceParser.java`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/java-backend/src/main/java/com/codeatlas/parser/java/JavaSourceParser.java) to preserve `enum_constants` on `EnumDeclaration` (`kind = "class"`, `metadata.declaration_kind = "enum"`) and `record_components` on `RecordDeclaration` (`kind = "class"`, `metadata.declaration_kind = "record"`) alongside `@interface` `AnnotationDeclaration` (`kind = "interface"`, `metadata.declaration_kind = "annotation"` with `AnnotationMemberDeclaration` represented as `method` nodes), leaving `graph.v1.schema.json` and regular class/interface parsing unchanged.
  - Expanded [`JavaSourceParserTest.java`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/java-backend/src/test/java/com/codeatlas/parser/java/JavaSourceParserTest.java) with assertions for enum constants/constructors/methods, record components/compact constructors/methods, multi-member annotations, exact metadata & source coordinates, and non-regression of plain `class`/`interface` metadata.
  - Re-verified across all suites: Maven `34/34` (`23.523 s`), shared schema `10/10` (`0.375s`), Python `pytest` `46/46` (`6.07s`), frontend `typecheck` (`0` errors), `vite build` (`1,690` modules in `6.30s`), and Vitest `30/30` (`17.97s`).
  - Remaining static limitations: enum constant anonymous class bodies (e.g. constant-specific method overrides) and implicit compiler-synthesized record component accessor calls not written as explicit AST methods are not synthesized as separate method nodes.
- **`ACC-2` Python PEP 420 Namespace Package Resolution, Multi-Root Support & Ambiguity Handling:**
  - Updated [`symbol_index.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/app/parsers/symbol_index.py) and [`python_ast_parser.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/app/parsers/python_ast_parser.py) (plus [`python-service/README.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/README.md)) to:
    - Accept optional `source_roots` in `parse_directory`/`parse_files` and recognize `src/` and manifest container roots (`pyproject.toml`, `setup.py`, `setup.cfg` without `__init__.py`), enabling multiple roots to contribute disjoint modules into a shared PEP 420 namespace package (`metadata.namespace_package = true`, nullable file coordinates) while ignoring arbitrary non-Python/non-identifier folders.
    - Detect colliding dotted module candidates across roots via `module_candidates_by_dotted` / `ambiguous_dotted_modules` so ambiguous imports are never arbitrarily resolved and emit `UNRESOLVED_IMPORT` ambiguity diagnostics instead of fabricated edges.
  - Added `test_simple_and_nested_namespace_packages_alongside_regular_packages` and `test_multiple_source_roots_unresolved_and_ambiguous_namespace_candidates` in [`test_python_ast_parser.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/tests/test_python_ast_parser.py) covering simple & nested namespace packages, regular `__init__.py` regression, multi-root namespace merging, unresolved/escaping imports, and ambiguous candidate rejection.
  - Verified after edits: Python `pytest` **`48/48` passed** (`6.75s`), shared graph schema `unittest` **`10/10` passed** (`0.290s`), and Java Maven **`34/34` passed** (`21.756 s`, including live Uvicorn integration tests).
  - Remaining static limitations: FastAPI `AnalyzeRequest` currently parses uploaded ZIP workspaces via a single repository root (stopping automatically at non-identifier wrappers, `src/`, and manifest directories rather than user-configurable `PYTHONPATH` lists), wildcard `from <ns_pkg> import *` cannot enumerate namespace children dynamically, and runtime `pkgutil`/`importlib`/mutable `__path__` edits remain out of scope.
- **`SEC-1` FastAPI & Spring Boot Internal Security Hardening:**
  - Hardened [`config.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/app/config.py) and [`main.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/app/main.py) with `APP_ENV`/`ENVIRONMENT` and `REQUIRE_INTERNAL_TOKEN` so production startups fail safely (`RuntimeError`) when `INTERNAL_API_TOKEN` is missing, while maintaining `127.0.0.1:8001` loopback defaults and aligning [`application.properties`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/java-backend/src/main/resources/application.properties) + [`CodeAtlasProperties.java`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/java-backend/src/main/java/com/codeatlas/config/CodeAtlasProperties.java) default base URL to `http://127.0.0.1:8001`.
  - Added [`ProdSecurityConfig.java`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/java-backend/src/main/java/com/codeatlas/config/ProdSecurityConfig.java) (`@Profile("prod")`) to fail Spring Boot startup safely when `INTERNAL_API_TOKEN` is unset in `prod`.
  - Strengthened [`analysis_service.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/app/services/analysis_service.py) (`_resolve_confined_workspace_root` & `_has_symlink_ancestor`) to reject symlinked workspace roots and symlinked intermediate directories in addition to `..` traversal, out-of-root paths, and nonexistent directories (`ALLOW_WORKSPACE_PATH=false` by default).
  - Updated [`.env.example`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/.env.example), [`python-service/.env.example`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/.env.example), [`docs/deployment.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/deployment.md), and [`docs/security-and-validation.md`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/docs/security-and-validation.md).
  - Expanded [`test_fastapi_service.py`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/python-service/tests/test_fastapi_service.py), [`PythonAnalysisClientTest.java`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/java-backend/src/test/java/com/codeatlas/client/python/PythonAnalysisClientTest.java), and [`Phase4CEndToEndIntegrationTest.java`](file:///C:/Users/satya/OneDrive/Desktop/CodeAtlas/java-backend/src/test/java/com/codeatlas/integration/Phase4CEndToEndIntegrationTest.java) covering production startup misconfiguration, token-protected live Spring Boot $\to$ FastAPI E2E, `401` on direct unauthenticated internal requests, nonexistent workspace paths, and symlink escape attempts.
  - Verified after edits: Python `pytest` **`49/49` passed** (`6.65s`), Java Maven **`35/35` passed** (`28.246 s`), and shared graph schema `unittest` **`10/10` passed** (`0.237s`).

- **NFR-2 — Reproducible Empirical Evaluation (`run_evaluation.py`, `results.json`, `results.csv`, `docs/evaluation-plan.md`)**:
  - Extended [`tests/evaluation/run_evaluation.py`](./tests/evaluation/run_evaluation.py) to isolate runtime files in `%TEMP%`, measure **analysis success rate** (`16/16 = 100.0%` across 7 benchmark repos + 9 multi-tier scaling runs), capture full **repository inventory** (ZIP/uncompressed bytes, Java/Python file counts, LOC, node/edge counts, duration), track **diagnostic resolution coverage** (`100.0%` internal import coverage across all 7 repos, recording `UNRESOLVED_CALL: 2` on `python-sample-mini` and `UNRESOLVED_CALL: 1` on `python-pep420-bench`), verify **structural metric generation** across all 5 `edgeKind` granularities (`35/35 = 100.0%`), validate **JSON & CSV `/report` export correctness** (`7/7 = 100.0%`), and write machine-readable [`tests/evaluation/results.csv`](./tests/evaluation/results.csv) alongside [`tests/evaluation/results.json`](./tests/evaluation/results.json).
  - Updated [`docs/evaluation-plan.md`](./docs/evaluation-plan.md) with explicit metric definitions separating directly measured results from extrapolated capacity estimates and pending live participant usability trials.
  - Verified live benchmark execution (`2026-11-30T19:30:21Z`, exit code `0`, `16/16` succeeded; cycle SCC `F1 = 1.0`, change impact `F1 = 0.8889`, `300`-file mean upload `2,222.86 ms` / max `2,505.34 ms` with `91.65%` headroom and `341.87 MB` combined Peak RSS) plus post-edit test suites: Python `pytest` **`49/49` passed** (`5.95s`), Java Maven **`35/35` passed** (`24.487 s`), and shared graph schema `unittest` **`10/10` passed** (`0.211s`).

- **NFR-3 — Comprehensive Browser End-to-End Testing (`tests/e2e/codeatlas.e2e.spec.ts`, `tests/e2e/support/e2eHarness.mjs`)**:
  - Extended [`tests/e2e/support/e2eHarness.mjs`](./tests/e2e/support/e2eHarness.mjs) to generate deterministic `acyclic-dag-mini.zip` fixtures alongside `java-sample-mini.zip`, `python-sample-mini.zip`, `mixed-polyglot-mini.zip`, `zip-slip-evil.zip`, and `not-a-zip.txt`, isolate runtime artifacts in `%TEMP%/codeatlas-e2e-runtime` (`E2E_RUNTIME_DIR`), track the Spring Boot JVM child PID for clean Windows teardown, and keep `INTERNAL_API_TOKEN`, `ENABLE_API_DOCS=false`, and `ALLOW_WORKSPACE_PATH=false` enabled across the E2E stack.
  - Expanded [`tests/e2e/codeatlas.e2e.spec.ts`](./tests/e2e/codeatlas.e2e.spec.ts) to **`12` serial Playwright tests** covering Workflows A–F end-to-end: startup empty states & 8-route sidebar navigation + Settings telemetry (`A1`), Java/Python/Mixed/Acyclic ZIP uploads & directory search/language filters (`B1–B3`), Cytoscape render, node inspector, filters, `FE-1` project switching & loading/error `Retry` recovery (`C1–C2`), cyclic vs. acyclic SCC verification & `INT-1` edge-kind switching (`D1`), Change Impact hop expansion (`1` vs `3`), path evidence & invalid-input/`400 INVALID_MAX_HOPS` validation (`E1`), Code Metrics `Edge Basis` granularity switches (`F1`), JSON/CSV export downloads with schema & row parity (`F2`), modal deletion (`B4`), invalid/Zip-Slip error & recovery (`B5`), `afterAll` API project cleanup, and failure attachment of `browser-diagnostics.txt` alongside Playwright screenshots/traces.
  - Updated [`README.md`](./README.md) (E2E prerequisites & environment variables) and [`TESTING_STRATEGY.md`](./TESTING_STRATEGY.md) (`12/12` E2E & updated test matrix). No existing CI pipeline existed in the repository, so no extraneous CI files were added.
  - Verified after edits:
    - Playwright E2E (`npm --prefix tests/e2e run test:e2e`): **`12/12` passed** (`47.6s`, Chrome/Chromium headless).
    - Frontend (`npm test` / `typecheck` / `build`): **`30/30` Vitest passed** (`6/6` files, `155.75s`), `tsc -b --noEmit` (`0` errors), Vite production build (`1,690` modules, `19.94s`).
    - Python `pytest` (`python-service\tests`): **`49/49` passed** (`7.35s`).
    - Java Maven (`java-backend\pom.xml`): **`35/35` passed** (`26.994 s`).
    - Shared Graph Schema (`shared\graph-schema\tests`): **`10/10` passed** (`0.364s`).

- **Phase 8A–8F — Evaluation Audit, Harness Instrumentation, Provenance, Seeded Run, Report/Chart Generation & Usability Package (`2026-12-01`)**:
  - **Phase 8A–8B (Evaluation Audit & Harness Instrumentation):** Extended [`tests/evaluation/run_evaluation.py`](./tests/evaluation/run_evaluation.py) and [`tests/evaluation/ground_truth.json`](./tests/evaluation/ground_truth.json) to validate exact Change-Impact `hop_distance`, `impact_tier` (`direct` vs. `indirect`), and contiguous graph evidence paths (`shortest_path`), preserve every raw scaling trial (`raw_trials`, retaining failed trials and computing summary means strictly over successful trials), and parse direct structured log timings (`java_parse_ms`, `python_parse_ms`, `graph_build_ms`, `initial_metrics_ms`, `python_analyze_rpc_ms`, `persistence_ms` with `estimated_fields: []`).
  - **Phase 8C (Reproducible Provenance):** Added `--seed` (default `2026`), `random.Random(seed)` synthetic scaling generation, `dataset_catalog` provenance metadata (`origin`, `license`, `purpose`, `purposes`), sorted per-file SHA-256 & aggregate `manifest_sha256` digests (`build_dataset_manifest` excluding caches/ZIPs/logs/evaluation outputs), `harness_version`, `git_commit` (`"unavailable"` fallback), and `provenance` rows in [`tests/evaluation/results.csv`](./tests/evaluation/results.csv).
  - **Phase 8D (Full Seeded Execution — Historical Backup Preserved):** Archived the `2026-11-30` snapshot to [`tests/evaluation/historical/nfr2-2026-11-30/`](./tests/evaluation/historical/nfr2-2026-11-30/) and executed `run_evaluation.py --seed 2026` (`2026-12-01T08:13:36Z`): **`16/16` (`100.00%`)** runs succeeded, `depends_on` F1 **`0.9200`**, `imports` F1 **`0.9000`**, Tarjan SCC F1 **`1.0000` (`8/8`)**, Change-Impact P/R/F1 **`0.9231` / `0.8571` / `0.8889`** with **`12/12`** hop, tier, and contiguous evidence-path validity, structural metrics **`35/35`**, JSON/CSV exports **`7/7`**, and `Small`/`Medium`/`Larger` (`scalability-only`) scaling **`338.50 ms` / `1,284.70 ms` / `3,517.70 ms`** mean upload with **`261.64 MB` / `284.51 MB` / `376.31 MB`** combined Peak RSS (`0/9` failures).
  - **Phase 8E (Reproducible Report & Charts):** Added pure-stdlib [`tests/evaluation/generate_report.py`](./tests/evaluation/generate_report.py) + [`tests/evaluation/test_report_generator.py`](./tests/evaluation/test_report_generator.py), generating [`docs/evaluation-results.md`](./docs/evaluation-results.md) and 6 vector SVG charts under `tests/evaluation/generated/`.
  - **Phase 8F (Human Usability Protocol — Trials Pending):** Created [`docs/usability-test-protocol.md`](./docs/usability-test-protocol.md), [`docs/usability-participant-response-template.md`](./docs/usability-participant-response-template.md), [`docs/usability-facilitator-checklist.md`](./docs/usability-facilitator-checklist.md), and [`docs/usability-results.md`](./docs/usability-results.md) (`PENDING` — `0` live participant sessions; strictly separate from Playwright E2E).
  - **Final Phase 8 Regression Verification (`frontend/` untouched):** Java Maven **`35/35` passed** (`25.250 s`), Python & Evaluation pytest **`64/64` passed** (`6.75s`: `50` Python service + `12` evaluation harness + `2` report generator), and Shared Graph Schema **`10/10` passed** (`0.221s`).
