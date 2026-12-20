# CodeAtlas — Complete Project Audit Report (All Phases)

> **Audit Date:** 2026-12-04  
> **Project Root:** `C:\Users\satya\OneDrive\Desktop\CodeAtlas`  
> **Audit Mode:** Strictly read-only inspection and test execution (no production code, tests, or existing docs were modified; no Git commits made).

---

## 1. Executive Summary

CodeAtlas is a substantially implemented, working multi-service static architecture analysis platform comprising a **Shared JSON Graph Schema (`v1`)**, a **Java 23/25 Spring Boot (`3.5.16`) Backend & JavaParser Module**, a **Python (`3.14.10`) FastAPI + AST + NetworkX Analysis Engine**, a **React (`18.3.1`) + TypeScript + Vite + Cytoscape.js Dark Editorial Tech Frontend**, and a **Reproducible Evaluation & Documentation Suite**.

Across all component-level and backend integration suites executed during this audit, **182 automated checks passed**:
- Shared Graph Schema (`unittest`): **10/10 passed**
- Python FastAPI, AST Parser, Graph Engine & Evaluation Harness (`pytest`): **64/64 passed** *(note: 7 of these fail with `FileNotFoundError` unless `java-backend` `java25` `mvn test` has first generated `java-backend/target/test-artifacts/java-sample-mini.actual-graph.json`)*
- Java Backend & Spring Boot Integration (`Java 25` default profile): **37/37 passed**
- Java Backend & Spring Boot Integration (`Java 23` `-Pjava23` profile): **37/37 passed**
- Frontend TypeScript typecheck (`tsc -b --noEmit`), Vitest (**34/34 passed**), and production build (`vite build`): **passed**

However, the project is **not yet ready for final offline sign-off** (`NEEDS ATTENTION`) due to one immediate execution blocker uncovered during E2E testing, several security/functional gaps, and widespread documentation drift:
1. **Playwright E2E Suite Failed in `globalSetup`:** `npm --prefix tests/e2e run test:e2e` timed out waiting for Spring Boot (`http://127.0.0.1:18080/health`) because no pre-built `java-backend/target/codeatlas-java-backend-0.1.0-SNAPSHOT.jar` exists and `tests/e2e/support/e2eHarness.mjs` invokes `mvn.cmd -o -f pom.xml spring-boot:run`, which fails with `PluginResolutionException` because `spring-boot-buildpack-platform:3.5.16`, `spring-boot-loader-tools:3.5.16`, and `maven-shade-plugin:3.6.0` are absent from the local Maven repository cache (`C:\Users\satya\.m2\repository`).
2. **Parser & Graph Engine Gaps:** JavaParser is locked to `LanguageLevel.JAVA_17` and collides on same-arity overloaded methods; Python AST parser has an incomplete inherited-`__init__` lookup loop and several scope/edge resolution gaps; NetworkX metrics omit Robert C. Martin's instability metric ($I = C_e / (C_a + C_e)$).
3. **Security & Reliability Gaps:** No authentication/RBAC on public REST endpoints, CSV formula injection risk in CSV exports, missing HTTP request/graph payload caps on the stateless FastAPI service, missing `Access-Control-Expose-Headers: Content-Disposition` in Spring CORS, and missing per-IP rate limiting.
4. **Documentation Drift & Pending Deliverables:** Multiple docs and screenshots still cite legacy `25 MB` upload limits, Java `17`/`23` + Spring Boot `3.4.3`, and outdated test counts (`28/28`, `30/30`, `34/34`, `35/35`, `44/44`, `10/10`); team/supervisor fields retain placeholders; and live usability evaluation (`docs/usability-results.md`) remains `PENDING` (`0` sessions).

---

## 2. Phase-by-Phase Completion Status

Status legend:
- **COMPLETE** — implementation and verification successful.
- **PARTIALLY COMPLETE** — some functionality exists but is incomplete.
- **NOT COMPLETE** — implementation is missing.
- **BLOCKED** — verification could not be performed.
- **NEEDS ATTENTION** — implementation exists but has a significant issue.

| Phase | Area | Status | Justification Summary |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Planning and Architecture | **COMPLETE** | All 11 root specification, architecture, DB, API, plan, testing, progress, and config docs exist and align with the modular Spring Boot + FastAPI + React + SQLite + Shared Schema architecture. |
| **Phase 1** | Shared Graph Schema & Sample Repos | **COMPLETE** | Draft 2020-12 `graph.v1.schema.json`, `validator.py`, 3 sample repos (+ ZIPs), and 6 expected fixtures exist and pass `10/10` regression tests (minor validator edge cases noted). |
| **Phase 2A** | Java Source Parser | **NEEDS ATTENTION** | JavaParser + SymbolSolver extraction works and passes `7/7` tests (`JavaSourceParserTest`), but `LanguageLevel.JAVA_17` is hardcoded, same-arity overloads collide in `JavaSymbolIndex`, and hierarchy recursion risks `StackOverflowError`. |
| **Phase 2B** | Python Source Parser | **NEEDS ATTENTION** | Static `ast` parsing + PEP 420 support pass `11/11` tests (`test_python_ast_parser.py`), but inherited `__init__` lookup is unfinished, nested classes inside functions collide, and multi-part dotted base refs fail. |
| **Phase 3** | Graph Analysis Engine | **NEEDS ATTENTION** | Normalizer, SCC cycles, degree metrics, reverse-BFS impact, and filters pass `22/22` tests (`test_graph_engine.py`), but Robert C. Martin's `instability` ($I$) metric is missing and empty filter outputs violate `minItems: 1`. |
| **Phase 4A** | Spring Boot Backend & SQLite | **COMPLETE** | Dual Java 25 (default) & Java 23 (`-Pjava23`) profiles, SQLite WAL + FK cascade schema, 100 MB multipart config, `ZipSecurityValidator`, controllers, and error handling pass `37/37` tests on both JDKs (minor notes below). |
| **Phase 4B** | FastAPI Python Service | **NEEDS ATTENTION** | FastAPI `/`, `/health`, `/internal/*` routes, Pydantic schemas, logging, CORS, and token guard pass `17/17` tests *when* Java test artifacts exist, but `/internal/*` lacks payload size limits and 7 tests fail cleanly if `target/test-artifacts/` is absent. |
| **Phase 4C** | Java & Python Service Integration | **COMPLETE** | `PythonAnalysisClient` timeouts, `X-Internal-Token` scoping, DTO alignment, sanitized `4xx`/`5xx`/`502`/`504` error mapping, and two-stage schema validation are verified in `PythonAnalysisClientTest`, `Phase4CEndToEndIntegrationTest`, and `Phase4CFailureHandlingTest`. |
| **Phase 4D** | Complete Backend Verification | **COMPLETE** | Upload-to-persistence pipeline, run history, graph/node/metrics/impact/report endpoints, and transaction rollback isolation pass in `CodeAtlasBackendIntegrationTest` and `Phase4DVerificationIntegrationTest` (minor run-state/round-trip notes). |
| **Phase 5** | Frontend Development | **COMPLETE** | All 8 routes + `NotFoundPage`, Dark Editorial Tech palette/typography, 100 MB client upload validation, Cytoscape interactions, real JSON/CSV exports, and read-only Settings diagnostics use live APIs (`tsc` + `34/34` Vitest + `vite build` passed). |
| **Phase 6** | Full-Stack Integration | **NEEDS ATTENTION** | Frontend API integration and Vitest integration suites pass, but live Playwright E2E failed in `globalSetup` (`mvn -o spring-boot:run` missing `3.5.16` plugin artifacts) and Spring CORS omits `Content-Disposition` exposure. |
| **Phase 7** | Security, Performance & Reliability | **NEEDS ATTENTION** | Strong ZIP-bomb/Zip-Slip/symlink/static-only protections and seeded 300-file benchmarks exist, but public endpoints lack auth/rate limiting, CSV export lacks formula-injection escaping, FastAPI lacks body caps, and offline `3.5.16` run/packaging fails. |
| **Phase 8** | Documentation & Final Deliverables | **NEEDS ATTENTION** | All 18 `docs/*.md`, 8 screenshots, evaluation report/SVGs (`--seed 2026`), and usability templates exist, but stale `25 MB`, `Java 17/23`, `Spring Boot 3.4.3`, and outdated test counts remain across multiple docs; usability sessions remain `PENDING`. |
| **Phase 9** | Final Project Readiness | **NEEDS ATTENTION** | Individual modules build and pass (`182` checks), yet full-stack E2E (`0/12` executed) is blocked by offline Maven `3.5.16` plugin artifacts / missing JAR, leaving full-stack runtime readiness unverified on the upgraded stack. |

---

## 3. Features Verified in Actual Code

### Phase 0 — Planning and Architecture (`COMPLETE`)
- **Verified files:** `PROJECT_SPEC.md`, `SYSTEM_ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `API_DOCUMENTATION.md`, `DATABASE_DESIGN.md`, `TEAM_ALLOCATION.md`, `TESTING_STRATEGY.md`, `PROGRESS.md`, `README.md`, `.env.example`, `.gitignore`.
- **Architecture alignment:** The three-tier architecture in `SYSTEM_ARCHITECTURE.md` (React/Vite UI on `:5173` -> Spring Boot gateway + SQLite + JavaParser on `:8080` -> Python FastAPI + AST + NetworkX on `127.0.0.1:8001`) matches actual modules (`frontend/`, `java-backend/`, `python-service/`, `shared/graph-schema/`).
- **Documented intentional omission:** Optional `docker-compose.yml` from `IMPLEMENTATION_PLAN.md:98` is intentionally absent (`PROGRESS.md:203`: Docker not present on host).

### Phase 1 — Shared Graph Schema & Sample Repositories (`COMPLETE`)
- **Schema (`shared/graph-schema/graph.v1.schema.json`):** Draft 2020-12 JSON Schema (`additionalProperties: false` on root, `ProjectMetadata`, `GraphNode`, `GraphEdge`). Defines `NodeKind` (`project`, `package`, `module`, `file`, `class`, `interface`, `function`, `method`), `EdgeKind` (`imports`, `contains`, `inherits`, `implements`, `calls`, `depends_on`), `Language` (`java`, `python`, `system`), `Confidence` (`static`, `inferred_local`, `unresolved_external`), conditional `if/then` requirements for line coordinates (`start_line >= 1`, `end_line >= 1`) on code-bound nodes, and `evidence_file`/`evidence_line >= 1` on dependency edges.
- **Python Validator (`shared/graph-schema/validator.py:24-80`):** Performs schema validation plus duplicate node IDs, `end_line >= start_line`, node coordinate presence, edge endpoint existence, and edge evidence checks.
- **Samples & Fixtures:** `sample-repositories/{java-sample-mini,python-sample-mini,mixed-polyglot-mini}` (5, 5, 7 files) match `sample-repositories/zips/*.zip` file-for-file. `shared/graph-schema/fixtures/*.expected-graph.json` and `*.expected-analysis.json` pass line/file/node parity checks in `shared/graph-schema/tests/test_graph_schema.py`.

### Phase 2A — Java Source Parser (`NEEDS ATTENTION`)
- **Implementation (`java-backend/src/main/java/com/codeatlas/parser/java/`):**
  - `JavaSourceParser.java` (`L96-287`, `L515-547`): Uses `javaparser-symbol-solver-core:3.26.2` with `CombinedTypeSolver` (`ReflectionTypeSolver(false)` + `JavaParserTypeSolver` over `src/main/java` roots or `projectRoot`). Static-only AST parsing; uploaded code is never compiled or executed.
  - Pass 1 indexes `project`, `package`, `file`, `class` (including `enum` and `record`), `interface` (including `@interface`), nested types, and `method`/constructors/`CompactConstructorDeclaration`/`AnnotationMemberDeclaration`.
  - Pass 2 (`JavaRelationshipExtractor.java:50-385`) extracts `imports` (including `import static`), `inherits`, `implements`, and `calls` (via `callExpr.resolve()` plus deterministic AST fallbacks for `this`, `super`, `NameExpr`, `this.field`, and static imports), emitting `EXTERNAL_IMPORT`, `EXTERNAL_CALL`, `UNRESOLVED_CALL`, and `MALFORMED_FILE` diagnostics.

### Phase 2B — Python Source Parser (`NEEDS ATTENTION`)
- **Implementation (`python-service/app/parsers/python_ast_parser.py`, `symbol_index.py`, `models.py`):**
  - Pure UTF-8 `ast.parse()` (never executes code), isolates syntax/encoding failures into `MALFORMED_FILE` diagnostics (`python_ast_parser.py:125-136`).
  - Supports regular packages, PEP 420 namespace packages, `src/` layouts, manifest roots (`pyproject.toml`, `setup.py`, `setup.cfg`), and `source_roots` (`_resolve_module_identity`, `L1014-1040`).
  - Pass 1 emits `package`, `module`, `file`, `class`, `function`, `method` nodes + `contains` edges. Pass 2 extracts absolute/relative `imports`, class base `inherits`, and statically resolvable `calls`.

### Phase 3 — Graph Analysis Engine (`NEEDS ATTENTION`)
- **Normalizer (`python-service/app/graph/normalizer.py:36-276`):** Merges Java + Python subgraphs, reconciles/rejects conflicting node definitions (`GraphConflictError`), deduplicates edges, and synthesizes file-level `depends_on` edges (`derived_from_json`) excluding `contains`, `unresolved_external`, self-loops, and null-file packages.
- **Cycles (`python-service/app/graph/cycles.py:14-135`):** `build_dependency_digraph` + `nx.strongly_connected_components` flags non-trivial SCCs and self-loops, returning sorted shortest closed BFS `cycle_path`/`sample_path`.
- **Coupling Metrics (`python-service/app/graph/metrics.py:11-124`):** Computes per-node `in_degree`, `out_degree`, `total_degree`, `direct_dependencies`, `direct_dependents`, `in_cycle`, `scc_id`, and repository summary totals across `EDGE_KIND_DEFAULT_NODE_KINDS`.
- **Change-Impact Analysis (`python-service/app/graph/impact.py:11-115`):** Deterministic sorted-neighbor reverse BFS over `digraph.reverse(copy=False)` with `max_hops` (`0..6` or `None`), `direct`/`indirect` tiers, forward paths, and `evidence_steps`.
- **Filtering (`python-service/app/graph/filters.py:12-132`):** Non-mutating filtering by `languages`, `node_kinds`, `edge_kinds`, `file_path` prefix/exact, `search`, and undirected `focus_node_id` + `depth`.

### Phase 4A — Spring Boot Backend & SQLite (`COMPLETE`)
- **Build & Profiles (`java-backend/pom.xml`):** Spring Boot `3.5.16`; `java25` profile active by default (`--release 25` -> `target/`); `-Pjava23` profile (`--release 23` -> `target-java23/`); `maven-clean-plugin` `<failOnError>false</failOnError>` handles OneDrive/JDT directory locks during `clean`.
- **SQLite (`application.properties`, `SqliteConfig.java`, `schema.sql`):** Hikari pool size `4`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, `PRAGMA journal_mode = WAL`; 5 tables (`projects`, `analysis_runs`, `nodes`, `edges`, `metrics`) with `ON DELETE CASCADE` and 7 indexes.
- **Upload & ZIP Hardening (`application.properties:12-23`, `CodeAtlasProperties.java:114-172`, `ZipSecurityValidator.java`):** `100 MB` upload / `110 MB` multipart request / `120 MB` Tomcat swallow cap; rejects non-`.zip`/empty/invalid magic bytes, >5000 entries, symlinks, `..`/absolute/drive-letter Zip-Slip traversal, duplicates, >2 MB single file, >250 MB uncompressed, >100x compression ratio, NUL/non-UTF-8 files, and 0-supported-file archives. `WorkspaceManager` isolates temp dirs (`codeatlas-<uuid>`) and cleans up in `ProjectService` `finally`.
- **REST Endpoints:** `ProjectController` (`POST /api/projects`, `GET /api/projects`, `GET/DELETE /api/projects/{id}`, `/runs`, `/runs/{runId}`), `GraphController` (`/graph`, `/nodes`, `/metrics`, `/impact`, `/report?format=json|csv`), `HealthController` (`GET /health`), `GlobalExceptionHandler`.

### Phase 4B — FastAPI Python Service (`NEEDS ATTENTION`)
- **App & Routes (`python-service/app/main.py`, `config.py`, `routes.py`):** Startup enforces `INTERNAL_API_TOKEN` when `APP_ENV=production` or `REQUIRE_INTERNAL_TOKEN=true`; exposes `GET /`, `GET /health` (public), and `POST /internal/{analyze,metrics,cycles,impact,filter,report}` protected by `hmac.compare_digest` on `X-Internal-Token` when configured. CORS defaults to `localhost:8080/5173` and `127.0.0.1:8080/5173`. Workspace path input is disabled by default (`ALLOW_WORKSPACE_PATH=false`). Structured `{error, detail, status, timestamp}` error envelopes suppress stack traces.

### Phase 4C — Java & Python Service Integration (`COMPLETE`)
- **HTTP Client (`PythonAnalysisClient.java:43-324`):** Uses `SimpleClientHttpRequestFactory` (`5s` connect, `30s` read, `2s` health), separate `analysisClient` (`X-Internal-Token`) and `healthClient`, DTOs aligned with FastAPI `schemas.py` (`@JsonProperty("from")`), sanitized upstream `detail` truncation, and deterministic `400/404/409/422/502/504` exception mapping.
- **Validation & Flow (`ProjectService.java:135-195`, `GraphSchemaValidator.java`):** JavaParser -> `GraphSchemaValidator` -> `/internal/analyze` -> `GraphSchemaValidator` -> `@Transactional` SQLite persistence.

### Phase 4D — Complete Backend Verification (`COMPLETE`)
- **Persistence & Queries (`GraphPersistenceService.java`):** Atomic `saveAnalysisResult` guards `409 DUPLICATE_ANALYSIS_RUN`, stores `repo_summary`, `scc_cycle`, `node_coupling`, `parse_summary`, `parse_diagnostics`, serves `depends_on` metrics from SQLite, and delegates dynamic metrics / impact / neighborhood filtering to FastAPI. Verified by `CodeAtlasBackendIntegrationTest` (6) and `Phase4DVerificationIntegrationTest` (6).

### Phase 5 — Frontend Development (`COMPLETE`)
- **Stack & Design System (`frontend/package.json`, `index.html`, `styles/tokens.css`, `tailwind.config.ts`, `CodeAtlasLogo.tsx`):** React 18.3.1, TypeScript (`strict: true`), Vite 6, Tailwind 3.4.17, Cytoscape 3.30.2, React Router 6.28.2. Dark Editorial Tech palette (`#101522` midnight, `#192235` navy, `#1F2A3F` surface, `#29364B` slate, `#528BFF` blue, `#9878FF` violet, `#54D6D0` cyan) and typography (`Space Grotesk`, `Inter`, `JetBrains Mono`).
- **Pages & Real API Usage (`frontend/src/pages/*`, `apiClient.ts`, `WorkspaceContext.tsx`):**
  - `OverviewPage`, `ProjectsPage` (+ `UploadProjectCard` enforcing `104857600` bytes / 100 MB, progress bar, search/sort, run switcher, delete confirmation `Modal`), `ArchitectureMapPage` (+ `CytoscapeGraphCanvas` zoom in/out/fit/re-run layout, `cose`/`breadthfirst`/`grid`/`circle`, search/language/granularity/edge/node filters, neighborhood focus, cycle highlighting, `NodeInspectorPanel`, FE-1 project-switch state reset), `DependencyAnalysisPage` (SCC cards, sortable edge table), `ChangeImpactPage` ("Potential Impact Set" disclaimer, 1–6 hops, expandable evidence paths), `CodeMetricsPage`, `ReportsPage` (JSON preview tabs, copy JSON, Blob CSV/JSON export), and `SettingsPage` (read-only live diagnostics & tokens — no fake toggles or fabricated metrics anywhere).

### Phase 6 — Full-Stack Integration (`NEEDS ATTENTION`)
- Frontend `apiClient.ts` (`30s` request timeout, `120s` upload timeout) aligns with Spring Boot `CorsConfig.java`, `application.properties`, and FastAPI endpoints in unit/mocked tests and Java backend integration tests.
- Full-stack browser integration (`tests/e2e/codeatlas.e2e.spec.ts` + `e2eHarness.mjs`) exists with 12 comprehensive specs (`A1`, `B1`–`B5`, `C1`–`C2`, `D1`, `E1`, `F1`–`F2`), **but could not execute live in this audit** due to the offline Maven `3.5.16` plugin failure below.

### Phase 7 — Security, Performance & Reliability (`NEEDS ATTENTION`)
- Verified controls: static-only AST parsing (integration-tested against malicious `setup.py`/`evil_script.py`/`pom.xml`), ZIP hardening (`ZipSecurityValidatorTest`), `ProdSecurityConfig` fast-fail on missing `INTERNAL_API_TOKEN`, hidden stack traces (`application.properties:27-28`), and seeded evaluation scaling benchmarks up to 300 files (`1,382` nodes, `2,230` edges) in `tests/evaluation/results.json`.
- Remaining security/reliability gaps detailed in Section 8.

### Phase 8 — Documentation & Final Deliverables (`NEEDS ATTENTION`)
- All planned docs (`README.md`, 3 service READMEs, `docs/deployment.md`, `docs/architecture.md`, `docs/api-contract.md`, `DATABASE_DESIGN.md`, `docs/final-testing-report.md`, `docs/user-manual.md`, `docs/presentation-slides.md`, `docs/final-project-report.md`, `docs/viva-qa-guide.md`, `docs/viva-and-deliverables.md`, `docs/evaluation-plan.md`, `docs/evaluation-results.md`, 6 SVGs, 8 screenshots, and usability protocol/templates) exist.
- Evaluation results (`tests/evaluation/results.json --seed 2026`) contain genuine SHA-256 dataset manifests, host telemetry, raw trial timings/RSS, and honest static-analysis FPs/FNs; usability evaluation (`docs/usability-results.md`) honestly states `PENDING` (`0` sessions). Specific doc inconsistencies detailed in Section 9.

### Phase 9 — Final Project Readiness (`NEEDS ATTENTION`)
- Component builds and tests pass cleanly across Schema, Python, Java 25, Java 23, and Frontend, **but** full-stack startup via `tests/e2e` offline `mvn -o spring-boot:run` fails and no runnable fat JAR is built in `java-backend/target/`.

---

## 4. Test Commands Executed & 5. Actual Test Results

All test commands below were executed directly during this audit on `2026-12-04`.

| Suite | Exact Command Executed | Outcome | Details |
| :--- | :--- | :--- | :--- |
| **Shared Graph Schema** | `.\python-service\.venv\Scripts\python.exe -m unittest discover -s shared/graph-schema/tests -v` | **PASSED (10/10)** | `0.299s` — Draft 2020-12 meta-check, all 3 fixture pairs, sample file/line parity, negative validation cases. |
| **Java Backend (`java25` default)** | `$env:JAVA_HOME = "C:\Users\satya\.vscode\extensions\redhat.java-1.58.0-win32-x64\jre\25.0.4.1-win32-x86_64"; .\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -f java-backend\pom.xml clean test` | **PASSED (37/37)** | `BUILD SUCCESS` (`03:09 min`, `Failures: 0, Errors: 0, Skipped: 0`). Compiled 48 main + 7 test files with `[debug parameters release 25]`. |
| **Java Backend (`java23` profile)** | `$env:JAVA_HOME = "C:\Program Files\Java\jdk-23"; .\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -Pjava23 -f java-backend\pom.xml clean test` | **PASSED (37/37)** | `BUILD SUCCESS` (`02:12 min`, `Failures: 0, Errors: 0, Skipped: 0`). Compiled 48 main + 7 test files with `[debug parameters release 23]`. |
| **Python & Evaluation Pytest** | `.\python-service\.venv\Scripts\python.exe -m pytest python-service\tests tests\evaluation -v --tb=short` | **PASSED (64/64)** *(conditional)* | `7.44s` (`python-service/tests`: 50; `tests/evaluation`: 14) with 1 Starlette `httpx` deprecation warning. **Important caveat:** failed **7/50** when `java-backend/target/test-artifacts/java-sample-mini.actual-graph.json` was absent during `mvn clean`. |
| **Frontend Checks & Build** | `$env:Path = "...\.tools\node-v24.11.1-win-x64;" + $env:Path; npm run typecheck; npm test; npm run build` | **PASSED (34/34 + Build)** | `tsc -b --noEmit` exited `0`; `vitest run` passed `6` files / `34` tests (`188.72s`); `tsc -b && vite build` transformed `1690` modules into `dist/` (`17.23s`). |
| **Python Dependency Check** | `.\python-service\.venv\Scripts\python.exe -m pip check` | **PASSED** | `No broken requirements found.` |
| **Playwright E2E Suite** | `$env:Path = "...\.tools\node-v24.11.1-win-x64;" + $env:Path; $env:JAVA_HOME = "...\25.0.4.1-win32-x86_64"; npm --prefix tests/e2e run test:e2e` | **FAILED (0/12 ran)** | Aborted in `globalSetup` (`e2eHarness.mjs:219`): `Timed out waiting for Spring Boot Java backend at http://127.0.0.1:18080/health`. Root cause in Section 7. |

---

## 6. Missing or Incomplete Functionality

1. **Missing Robert C. Martin Coupling Metrics (`instability`, `Ca`, `Ce`):** `python-service/app/graph/metrics.py:83-98` and `schemas.py:228-242` expose `in_degree` and `out_degree`, but omit `instability` ($I = C_e / (C_a + C_e)$) and explicit `ca`/`ce` fields.
2. **Java Parser Missing Modern Java Syntax & Field Graph Support:** `JavaSourceParser.java:525` hardcodes `LanguageLevel.JAVA_17` (despite Java 23/25 backend compilation), so Java 21–25 language constructs in uploaded repos fail as `MALFORMED_FILE`. Neither the schema nor Java/Python parsers model `field`/`attribute` nodes or `USES_FIELD` edges.
3. **Java Overload & Hierarchy Bugs:**
   - `JavaSymbolIndex.java:56-59, 70-80` keys `methodsByKey` by `(owner, name, arity)` only, colliding when two overloads share the same parameter count.
   - `JavaSymbolIndex.java:85-113` (`findMethodInHierarchy`) passes `cu = null` on recursive parent lookup and lacks a cycle guard (risk of `StackOverflowError` on cyclic `extends`).
   - `JavaSourceParser.java:167` drops an entire `.java` file if `result.getProblems()` has any warning/problem.
4. **Python AST Parser Unfinished Resolution Paths:**
   - `symbol_index.py:85-100` (`find_class_init_or_node`) contains `# Check local bases...` inside a loop that never enqueues base classes, so instantiating subclasses with inherited `__init__` does not link to `Parent.__init__`.
   - `python_ast_parser.py:371-414` ignores `func_prefix` for a `ClassDef` nested inside a function, colliding on `<file>::Inner`.
   - `symbol_index.py:147-153` uses `split(".", 1)` instead of `rsplit(".", 1)` (breaking `pkg.mod.Base`).
   - `python_ast_parser.py` ignores `mod.Cls()` constructor assignment typing (`L951-957`), flattens `if TYPE_CHECKING:`/conditional imports via `ast.walk` (`L491`), misses calls inside decorators/default args (`L783`), and omits PEP 420 fallback for `from . import subpkg` (`L668-694`).
5. **Filter Empty Result Violates Graph Schema:** `python-service/app/graph/filters.py:49-92` returns `nodes: []` when no nodes match, violating `graph.v1.schema.json:32` (`minItems: 1`).
6. **Backend API Completeness & Consistency Gaps:**
   - No `POST /api/projects/{id}/runs` endpoint to trigger re-analysis on an existing project, even though DB tables support multi-run history.
   - `GraphController.java:58, 89` exposes `/nodes/{nodeId}` and `/impact/{nodeId}` path variables that cannot match CodeAtlas node IDs containing `/` (only query-param routes work).
   - `GraphPersistenceService.getGraph` and `getNodeDetails` return `200 OK` on `FAILED` runs instead of `400 ANALYSIS_NOT_COMPLETED` (`L324, L423`), and `resolveNodeKindsForGranularity` (`L768-771`) silently ignores `granularity` when `nodeKind` is set.
   - `ReportRequest.max_hops` (`schemas.py:119`) disallows `null` unlike `ImpactRequest.max_hops` (`L96`).
7. **Live Usability Evaluation Pending:** `docs/usability-results.md` has `0` participant sessions (`PENDING` in `tests/evaluation/results.json`), and external OSS benchmark validation was skipped (`external_oss_status` in `results.json`).

---

## 7. Failed Tests and Their Errors

### A. Playwright E2E Failure (Reproduced Directly)
- **Command:** `npm --prefix tests/e2e run test:e2e`
- **Stage:** `globalSetup` (`tests/e2e/support/globalSetup.mjs:4` -> `startE2EStack` -> `waitForHttpHealth` at `tests/e2e/support/e2eHarness.mjs:219`)
- **Error:**
  ```text
  Error: Timed out waiting for Spring Boot Java backend at http://127.0.0.1:18080/health (fetch failed).
  ...
  [ERROR] Failed to execute goal org.springframework.boot:spring-boot-maven-plugin:3.5.16:run (default-cli) on project codeatlas-java-backend:
  Cannot access central (https://repo.maven.apache.org/maven2) in offline mode and the artifact org.springframework.boot:spring-boot-buildpack-platform:jar:3.5.16 has not been downloaded from it before.
  Cannot access central (https://repo.maven.apache.org/maven2) in offline mode and the artifact org.springframework.boot:spring-boot-loader-tools:jar:3.5.16 has not been downloaded from it before.
  Cannot access central (https://repo.maven.apache.org/maven2) in offline mode and the artifact org.apache.maven.plugins:maven-shade-plugin:jar:3.6.0 has not been downloaded from it before.
  ```
- **Cause:** `e2eHarness.mjs:97-135` checks for `java-backend/target/codeatlas-java-backend-0.1.0-SNAPSHOT.jar` (absent), then spawns `mvn.cmd -o -f pom.xml spring-boot:run`. Upgrading Spring Boot from `3.4.3` to `3.5.16` left `3.5.16` `spring-boot-maven-plugin` runtime/repackage transitive dependencies uncached in `C:\Users\satya\.m2\repository\` (only `3.4.3` / `3.5.0` exist there).
- **Secondary E2E Code Note:** `tests/e2e/codeatlas.e2e.spec.ts:161-162` reads `body.projects ?? []` in `afterAll`, whereas `GET /api/projects` returns `items` (making `afterAll` API cleanup a no-op; temp DB teardown still cleans up). Also E2E tests do not exercise Cytoscape canvas toolbar buttons (`Zoom in/out`, `Fit`, `Re-run layout`), layout selector, or `Highlight Cycles` toggle.

### B. Conditional Python Test Dependency Failure (Observed During Clean Window)
- **Observation:** `python-service/tests/test_graph_engine.py:17-19, 68-70` and `test_fastapi_service.py:18-20, 205` read `java-backend/target/test-artifacts/java-sample-mini.actual-graph.json`. When `mvn clean` wipes `target/` (or when only `-Pjava23` runs, which writes to `target-java23/`), **7/50** Python tests fail immediately with `FileNotFoundError`. Running `mvn test` under default `java25` restores `64/64` passing tests.

---

## 8. Security and Performance Concerns

### Security Concerns
1. **No Public API Authentication or Authorization (`java-backend`):** `spring-boot-starter-security` is not configured. Any host/user able to reach Spring Boot (`0.0.0.0:8080` by default, since `server.address` is unset) can upload ZIPs, read projects/reports, and call `DELETE /api/projects/{id}`.
2. **CSV Formula Injection (`GraphPersistenceService.java:608-657, 962-971`):** `escapeCsv` quotes delimiters/newlines but does not neutralize leading `=`, `+`, `-`, `@`, `\t`, or `\r` in untrusted `name`, `node_id`, or `evidence_file` cells exported to CSV.
3. **Unbounded FastAPI Payloads & Resource-Guard Bypass:**
   - `python-service` (`schemas.py:34-120`) enforces no request body size limit, no max length on `python_files` or `content`, and no node/edge count limit on `/internal/*` `graph` JSON bodies.
   - `analysis_service.py:347-348` lets `max_hops: null` bypass `MAX_IMPACT_HOPS`, permitting unbounded BFS depth.
   - Non-prod FastAPI fails open if `INTERNAL_API_TOKEN` is blank (`routes.py:51-52`).
4. **ZIP & Input Validation Edge Cases:**
   - `ZipSecurityValidator.checkCompressionRatio` (`L284-285`) skips per-entry ratio validation when `entry.getCompressedSize() <= 0`.
   - `validateAndExtract` (`L66-79`) checks `file.getSize()` before streaming without a bounded `InputStream` wrapper.
   - `seenPaths` (`L150`) is case-sensitive on Windows NTFS (allowing case-collision overwrites), and uppercase `.JAVA`/`.PY` extensions are ignored (`L161-162`).
   - `PythonSourceFile.validate_relative_posix_path` (`schemas.py:40-50`) allows `".py"` and duplicate `file_path` entries in `AnalyzeRequest.python_files`.
   - `GraphNodeRepository.appendFilterClauses` (`L134-140`) does not escape SQL `LIKE` wildcards (`%`, `_`).
5. **Missing CORS Header Exposure & Security Headers:** `CorsConfig.java` omits `.exposedHeaders("Content-Disposition")` (causing `apiClient.ts:259` to fall back to client filenames cross-origin). HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Cache-Control: no-store`) are not configured; `application-prod.properties:4` enables `forward-headers-strategy=framework` without `internal-proxies` hardening.

### Performance Concerns
1. **Whole-Repo In-Memory Buffering (`ProjectService.java:328-340`):** `readPythonPayloads` loads every `.py` source string into Java heap and serializes a single JSON request to FastAPI; near the `250 MB` uncompressed limit this risks JVM/Python memory exhaustion or breaching the `30s` `python-service.read-timeout-ms`.
2. **Full Graph SQLite-to-Python Round-Trips (`GraphPersistenceService.java:344-357, 480-482, 556-558`):** `getGraph?focusNodeId=...`, dynamic `/metrics`, and `/impact` fetch every node and edge from SQLite and POST the entire `GraphDocument` to FastAPI per request. Additionally, `GraphEdgeRepository.findByRunIdAndNodeSubset` (`L76-107`) loads all run edges for the requested kinds and filters node endpoints in Java memory.
3. **Missing Rate Limiting / Concurrency Caps & Orphan Workspace Cleanup:** No throttling limits concurrent ZIP uploads/analyses; abrupt JVM termination leaves `codeatlas-*` temp directories under `codeatlas.temp-dir` without startup cleanup (`WorkspaceManager.java`).
4. **Ast Recursion & UI Rendering Limits:** `python_ast_parser.py:125` does not catch `RecursionError` on pathological Python nesting; `CodeMetricsPage` (`L448`) and `ChangeImpactPage` truncate displayed tables/pickers client-side (`200`/`250`/`120` items).

---

## 9. Documentation Inconsistencies

1. **Legacy `25 MB / 100 MB` Limits (Actual: `100 MB` upload / `250 MB` uncompressed / `110 MB` request):**
   - Stale in `SYSTEM_ARCHITECTURE.md:161-162`, `API_DOCUMENTATION.md:33-34`, `PROGRESS.md:153`, `docs/final-project-report.md:139`, `docs/presentation-slides.md:54`, `docs/viva-qa-guide.md:22,61`, and screenshot `docs/screenshots/02-projects-upload.png` (visibly shows `(max 25 MB, static-only parsing)`).
2. **Stale Test Counts & Internal Report Contradictions (Actual: `37` Java, `34` Vitest, `64` pytest, `10` schema, `12` E2E specs):**
   - `docs/final-testing-report.md` contradicts itself: Section 1 (`L17-21`) cites `28/28` Vitest, `34/34` Java, `44/44` Python, `10/10` E2E, whereas Section 4.3 (`L70-73`) cites `30/30` Vitest, `35/35` Java, `64/64` pytest, `12/12` E2E.
   - `TESTING_STRATEGY.md:40-44` and `PROGRESS.md:440-452` cite `35/35` Java and `30/30` Vitest (predating the 100 MB upload tests: +2 Java, +4 Vitest).
   - `docs/final-project-report.md:28,176-180`, `docs/presentation-slides.md:108-112,146`, and `docs/viva-qa-guide.md:99` cite `28/28` Vitest, `34/34` Java, `44/44` Python, `10/10` E2E (`126` total).
3. **Java Version & Spring Boot Drift (Actual: Spring Boot `3.5.16`, `java25` default + `-Pjava23`):**
   - Synchronized in `README.md`, `java-backend/README.md`, `SYSTEM_ARCHITECTURE.md`, `docs/architecture.md`, `docs/deployment.md`, and `docs/presentation-slides.md:46`.
   - Stale in `PROGRESS.md:18,20,88,99,124` (`Spring Boot 3.4.3`, `Java 17`), `docs/user-manual.md:16,44` & `docs/live-demo-script.md:24,59` (only document `JDK 23` without `-Pjava23` or `Java 25`), and `docs/final-project-report.md:94,168` / `docs/final-testing-report.md:5,18` (`Java 17+` / `JDK 23`).
4. **API, ERD & Module Doc Mismatches:**
   - `API_DOCUMENTATION.md` omits `latest_run` on `POST /api/projects` (`L38-57`), `runId`/`run_id` across `/graph`, `/impact`, `/report`, `cycle_path` & degree/list fields in `/metrics` (`L193-213`), `maxHops=0` lower bound & `disclaimer`/`direct_impact_count`/`evidence_steps` on `/impact` (`L223-258`).
   - `docs/architecture.md:113-133` ERD omits `NODES.metadata_json` and `EDGES.derived_from_json`.
   - `python-service/app/graph/README.md:48` omits `"module"` from `imports` default node kinds (`metrics.py:13`).
   - `PROGRESS.md:46` cites `architecture-diagrams.md` (actual file is `docs/architecture.md`); `.env.example:44` and `python-service/.env.example:15` omit `:5173` origins present in `python-service/app/config.py:54-59`.
   - Three different evaluation snapshots (Nov 30 initial, Nov 30 historical NFR-2, Dec 1 `--seed 2026`) are cited across different docs.
5. **Intentional Submission Placeholders:** `docs/final-project-report.md:13-16` and `docs/presentation-slides.md:11,152-159` retain `[Member 1..4]` / `[Faculty Guide]` / `[Department & Institution]` placeholders.

---

## 10. Environment and Dependency Issues

1. **Incomplete Local Maven Cache for Spring Boot `3.5.16`:** `C:\Users\satya\.m2\repository` has compile/test dependencies for `3.5.16` (so `-o test` succeeds), **but lacks `spring-boot-buildpack-platform:3.5.16`, `spring-boot-loader-tools:3.5.16`, and `maven-shade-plugin:3.6.0`**. Offline `mvn -o spring-boot:run` and `mvn -o package` fail, blocking `tests/e2e` and `tests/evaluation/run_evaluation.py` when run offline.
2. **Pre-Built Backend JAR Absent:** `java-backend/target/codeatlas-java-backend-0.1.0-SNAPSHOT.jar` does not exist; both E2E and evaluation harnesses fall back to `mvn.cmd -o spring-boot:run`.
3. **Dual-JDK Machine Path Split:** `C:\Program Files\Java\jdk-23` is installed system-wide, whereas JDK 25 exists only inside the VS Code RedHat extension (`C:\Users\satya\.vscode\extensions\redhat.java-1.58.0-win32-x64\jre\25.0.4.1-win32-x86_64`). `tests/evaluation/run_evaluation.py:370` defaults fallback to `jdk-23` when `JAVA_HOME` is unset, while `pom.xml` defaults to `java25` (`--release 25`), which fails if launched with JDK 23 without `-Pjava23`.
4. **OneDrive / VS Code JDT Directory Locks:** Running `mvn clean` while VS Code's Java extension is open inside OneDrive triggers non-fatal `AccessDeniedException` warnings on empty `target*\classes` folders (mitigated in `pom.xml` via `<failOnError>false</failOnError>`).
5. **Maven & Python Deprecation Warnings:** JDK 25 prints restricted-method (`JansiLoader`) and deprecated `sun.misc.Unsafe` (Guava) warnings during Maven runs; `fastapi 0.165.0` / `starlette 1.10.0` triggers `StarletteDeprecationWarning` for `httpx` in `TestClient`. No broken Python packages (`pip check` passed), and no automated CVE scanner (`OWASP Dependency-Check`, `pip-audit`, `npm audit`) is integrated in the build.
6. **Git Repository Absent:** Root is not a Git repository (`git status` exits `128`), so `tests/evaluation/results.json` records `"git_commit": "unavailable"`.

---

## 11. Final Project Readiness Assessment

**Overall Verdict: `NEEDS ATTENTION` (Strong Core MVP, Blocked on Offline E2E Packaging & Polish)**

- **Engineering Core:** The multi-language static analysis pipeline (JavaParser + Python `ast` -> Draft 2020-12 Shared Schema -> NetworkX SCC/coupling/reverse-BFS impact -> SQLite persistence -> Dark Editorial Tech Cytoscape UI -> reproducible evaluation harness) is **genuinely implemented, non-fabricated, and passes 182 unit/component/backend-integration checks** across Schema, Python, Java 25, Java 23, and Frontend.
- **Blocking & High-Priority Items Before Final Demonstration / Submission:**
  1. Populate the local `.m2` cache for Spring Boot `3.5.16` plugin dependencies (`spring-boot:run` / `package`) and build `codeatlas-java-backend-0.1.0-SNAPSHOT.jar`, then re-run and pass the full **12-spec Playwright E2E suite**.
  2. Synchronize stale documentation (`25 MB` -> `100 MB`, test counts `37` Java / `34` Vitest / `64` pytest / `12` E2E, Spring Boot `3.5.16` + Java 25/23, API contract & ERD updates), recapture `docs/screenshots/02-projects-upload.png`, and fill `[Member 1..4]` / faculty placeholders.
  3. Complete or formally scope out the `PENDING` usability sessions (`docs/usability-results.md`) and confirm whether Java 21–25 uploaded source parsing (`LanguageLevel.JAVA_17`) and Robert C. Martin `instability` ($I$) are required for final viva evaluation.
  4. Before any shared/networked deployment (beyond localhost demo), add API authentication/rate limiting, CSV formula escaping, FastAPI request size caps, and `Content-Disposition` CORS header exposure.
