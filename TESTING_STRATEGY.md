# CodeAtlas — Testing & Evaluation Strategy

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 3, 14, 15, 19)  
> **Core Principle:** *"Do not claim a target was achieved until it is supported by recorded experiments. A well-reported limitation is better than an unsupported accuracy claim."*

---

## 1. Three-Layer Automated Testing Pyramid

### Layer 1 — Unit Tests
- **JavaParser (`java-backend`, JUnit 5):**
  - Package, class, interface, method extraction with exact line numbers.
  - Imports, `extends`/`implements`, and intra-repo method call extraction.
  - Graceful handling of syntax errors and unresolvable external library calls.
- **Spring Boot Security & Services (`java-backend`, JUnit 5 + Mockito):**
  - `ZipSecurityValidator`: reject Zip Slip (`../../evil.txt`), symlink entries, zip bombs (oversized uncompressed stream / excessive compression ratio), excessive entry counts, empty archives, and non-ZIP files disguised with `.zip` extension.
  - Workspace cleanup verification (temp directories removed after both success and failure).
  - Query filtering, pagination, and JSON/CSV export formatting.
- **Python AST & NetworkX Engine (`python-service`, `pytest`):**
  - Python module, class, function, method, relative/absolute import, inheritance, and call extraction.
  - Handling `SyntaxError` in malformed `.py` files without crashing the request.
  - Graph normalization (`depends_on` derivation at file and symbol levels).
  - SCC cycle detection on: acyclic DAG, 2-node cycle, 3-node cycle, self-loop (`A -> A`), overlapping SCCs, and disconnected components.
  - In-degree, out-degree, and cycle-membership accuracy.
  - Reverse-BFS change-impact traversal across hop depths `1..N` with shortest evidence paths.
- **Frontend (`frontend`, Vitest / React Testing Library):**
  - API client response parsing & error state rendering.
  - Filter state logic, search matching, node inspector rendering, and export triggers.

### Layer 2 — Integration Tests
- **Mixed-Language Pipeline Integration (`java-backend/src/test/java/com/codeatlas/integration/`):**
  - `Phase4CEndToEndIntegrationTest` & `Phase4DVerificationIntegrationTest`: Upload `java-sample-mini.zip`, `python-sample-mini.zip`, and `mixed-polyglot-mini.zip` to Spring Boot while Python FastAPI (`uvicorn`) is running on an ephemeral port.
  - Verify combined SQLite persistence, schema compliance against `shared/graph-schema/graph.v1.schema.json`, exact fixture parity against `expected-graph.json` and `expected-analysis.json`, multi-run preservation, cascade delete, and `/graph` (filters, pagination, `focusNodeId`/`depth`), `/metrics`, `/impact`, and JSON/CSV `/report` responses.
- **Failure-Mode & Security Integration (`Phase4CFailureHandlingTest`, `PythonAnalysisClientTest`, `ZipSecurityValidatorTest`):**
  - Simulate FastAPI timeout (`504`), downtime/503 (`502`), malformed JSON (`502`), and invalid graph schema (`422`); verify Spring Boot marks `analysis_runs.status = FAILED`, preserves prior completed runs untouched, cleans temp workspaces, and returns sanitized JSON errors with no stack trace.
  - Verify Zip Slip, symlinks, zip bombs, oversized files, excessive entries, invalid UTF-8, duplicate paths, and non-execution of untrusted `.py`/build files.

### Current Verification Summary (Phase 8 / NFR-2 / NFR-3)
See [`docs/final-testing-report.md`](./docs/final-testing-report.md) for the consolidated test matrix, [`docs/evaluation-plan.md`](./docs/evaluation-plan.md) for the historical NFR-2 evaluation plan, and [`docs/evaluation-results.md`](./docs/evaluation-results.md) for the latest Phase 8D–8E seeded evaluation report and charts:
- **Java Backend (`mvn -o -f java-backend\pom.xml test`):** `35/35` JUnit 5 unit & live Spring Boot + FastAPI integration tests passing (verified cleanly in Phase 8 regression pass).
- **Python Service & Evaluation Suite (`pytest tests/evaluation/test_evaluation_harness.py tests/evaluation/test_report_generator.py python-service/tests -v`):** **`64/64`** pytest tests passing (`50` FastAPI/AST/graph-engine tests + `12` evaluation harness provenance/timing/impact tests + `2` reproducible report-generator tests).
- **Shared Schema (`unittest discover -s shared\graph-schema\tests -v`):** `10/10` schema & fixture validation tests passing.
- **Frontend (`npm test` / `typecheck` / `build`):** Unmodified in Phase 8; `6/6` files (`30/30` Vitest tests) + `tsc -b --noEmit` (`0` errors) + `vite build` baseline preserved from NFR-3.
- **Browser E2E (`npm --prefix tests/e2e run test:e2e`):** Unmodified in Phase 8; `12/12` Playwright Chromium/Chrome journeys preserved from NFR-3 (`strictly separate` from human usability trials).

### Layer 3 — End-to-End (E2E) Tests
- **Automated Playwright Browser Suite (`tests/e2e/codeatlas.e2e.spec.ts`, `NFR-3`):**
  - Orchestrates live FastAPI (`127.0.0.1:18001` with `INTERNAL_API_TOKEN`, `ENABLE_API_DOCS=false`, `ALLOW_WORKSPACE_PATH=false`), Spring Boot (`127.0.0.1:18080` against an ephemeral SQLite database in `%TEMP%/codeatlas-e2e-runtime/` or `E2E_RUNTIME_DIR`), and Vite React frontend (`127.0.0.1:15173`) using Chrome/Edge (`tests/e2e/playwright.config.ts`).
  - **Run command:** `npm --prefix tests/e2e run test:e2e` (or `npm --prefix frontend run test:e2e`) with Java 23 (`JAVA_HOME`) and `.tools/node-v24.11.1-win-x64` on `PATH`.
  - **Environment variables:** `E2E_BROWSER_CHANNEL`, `E2E_PYTHON_PORT` (`18001`), `E2E_BACKEND_PORT` (`18080`), `E2E_FRONTEND_PORT` (`15173`), `E2E_RUNTIME_DIR`.
  - **Failure & Isolation Guarantees:** Captures `pageerror`, `console` errors, local failed HTTP/network requests, Playwright screenshots (`only-on-failure`), execution traces (`retain-on-failure`), and `browser-diagnostics.txt`; deletes remaining E2E projects via `DELETE /api/projects/{id}` in `afterAll` and removes temporary runtime files in `globalTeardown`.
  - **Verified (`12/12` journeys passing across Workflows A–F):**
    1. **A1 (Startup & Navigation):** Empty dashboard state, all 8 sidebar navigation routes, empty-state views across pages, and live Settings health telemetry with zero console/page/local HTTP errors.
    2. **B1–B3, B4–B5 (Upload & Management):** Java (`java-sample-mini`), Python (`python-sample-mini`), mixed (`mixed-polyglot-mini`), and acyclic (`acyclic-dag-mini`) ZIP uploads, language/search directory filters, empty search state, confirmation modal deletion, and invalid-extension + Zip-Slip rejection with valid recovery.
    3. **C1–C2 (Architecture Visualization):** Cytoscape canvas render assertions, node selection & `NodeInspectorPanel` details, `granularity`/`language`/search filters, stale-selection-safe project switching (`FE-1`), plus deterministic loading state and recoverable API error `Retry` flow.
    4. **D1 (Dependency & Cycle Analysis):** Cyclic `java-sample-mini` (`BillingService.java` <-> `OrderService.java`) SCC detection, `INT-1` `Edge Kind` switching (`calls`, `implements`), and acyclic `acyclic-dag-mini` zero-false-positive verification (`RootApp.java`).
    5. **E1 (Change-Impact Analysis):** Reverse-BFS hop depth progression (`Max Hops = 1` vs `3`), path evidence toggle, candidate search empty state, out-of-range query clamping, and backend `400 INVALID_MAX_HOPS` validation.
    6. **F1–F2 (Metrics & Reports):** Code Metrics numeric coupling table + `INT-1` `Edge Basis` granularity switches, and JSON/CSV download validation against exact schema fields, 12-column headers, and `NODE_METRIC`/`EDGE` row counts.

---

## 2. Quantitative Evaluation Plan (Guide Section 14)

Beyond automated pass/fail tests, the team will conduct a formal experimental evaluation answering five key questions:

| Evaluation Question | Methodology | Recorded Metrics & Evidence |
| :--- | :--- | :--- |
| **1. Are extracted relationships correct?** | Manually inspect and label ground-truth `imports`, `inherits`/`implements`, and `calls` across selected Java and Python sample files; compare tool output vs. ground truth. | **Precision, Recall, and F1** broken down by language (`java`, `python`) and edge kind. (MVP target: $\ge 90\%$ precision on labeled import/dependency edges.) |
| **2. Does cycle detection work?** | Run on controlled synthetic graphs (acyclic, 2-node, multi-node, self-loop) and real repositories with known cycles. | **Exact SCC match rate**, false positives/negatives, and verified cycle path validity. |
| **3. Is change-impact useful?** | Introduce controlled hypothetical edits to selected modules; manually label expected affected dependents; compare against CodeAtlas's *Potential Impact Set* at $k=1,2,3$ hops. | **Precision, Recall, and F1** of predicted impact set + qualitative analysis of missed dynamic edges. |
| **4. How does it scale?** | Benchmark repositories of increasing size (Small: ~10–25 files, Medium: ~50–150 files, Larger: ~200–500 files) on a fixed local machine. | **Total analysis runtime (ms/s)**, **peak memory (MB)** per service, **node/edge counts**, and **failure rate**. |
| **5. Is it usable?** | Have 3–5 peer students/testers upload a sample repo, locate a cycle, inspect a node's impact set, and export a report without developer help. | **Task completion rate**, error count, time-on-task, and brief qualitative feedback summary. |

---

## 3. Evaluation Hygiene & Reporting Rules
1. **Fixed Environment & Provenance:** Record CPU, RAM, OS, Java version, Python version, FastAPI/NetworkX versions, `harness_version`, `git_commit` (`"unavailable"` if absent), `--seed` (default `2026`), and per-file/aggregate SHA-256 `dataset_manifests` in [`tests/evaluation/results.json`](./tests/evaluation/results.json) and [`tests/evaluation/results.csv`](./tests/evaluation/results.csv).
2. **Dataset Role Separation:** Committed curated/controlled benchmarks (`accuracy`, `cycle`, `impact`) are kept strictly separate from synthetic generated scaling tiers (`scalability-only`).
3. **Honest Error Analysis & Preservation:** Preserve raw trials and failed runs, never convert `None`/missing stage timings to `0`, and report **false positives** (e.g., unused static imports) and **false negatives** (e.g., `Class.forName`, `importlib.import_module`, unannotated local calls) alongside successes.
4. **Human Usability Integrity:** Human usability protocol, participant templates, facilitator checklists, and `PENDING` status tracking live under [`docs/usability-test-protocol.md`](./docs/usability-test-protocol.md) and [`docs/usability-results.md`](./docs/usability-results.md); no human usability results or SUS scores are ever simulated.
