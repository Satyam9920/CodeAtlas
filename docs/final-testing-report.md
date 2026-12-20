# CodeAtlas — Final Automated Testing & Verification Report

> **Verification Date:** `2026-11-30` (`Phase 12`)  
> **Project Root:** `C:\Users\satya\OneDrive\Desktop\CodeAtlas`  
> **Host Environment:** `Windows-11-10.0.26300-SP0` (`AMD64`), `12` logical cores, `7.71 GB` RAM, Oracle JDK `23`, Apache Maven `3.9.9`, Python `3.14.10` (`.venv`), Node.js `v24.11.1`, Google Chrome (`@playwright/test` `chrome` channel)

---

## 1. Consolidated Verification Summary

All **7 automated verification layers**, **hardened production-preview smoke checks**, and **Phase 11 experimental benchmarks** executed cleanly with **zero failures and zero skipped tests**:

| Layer / Suite | Tool & Target | Command Executed | Verified Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend Typecheck** | TypeScript `5.7.2` | `npm run typecheck` (in `frontend/`) | **`0` errors** (exit `0`) | Strict TypeScript check across `src/` |
| **Frontend Prod Build** | Vite `6.0.11` | `npm run build` (in `frontend/`) | **Built cleanly** (`1,690` modules) | Split chunks (`react-vendor`, `graph-vendor`, `ui-vendor`), `< 500 kB` each |
| **Frontend Unit & UI** | Vitest + RTL (`6` files) | `npm test` (in `frontend/`) | **`28 / 28` passed** | Covers routing, empty states, uploads, `FE-1`, `INT-1`, `ChangeImpactPage`, exports, mobile drawer |
| **Java Backend & Integration** | Maven + JUnit 5 (`7` suites) | `$env:JAVA_HOME="C:\Program Files\Java\jdk-23"; .\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -f java-backend\pom.xml test` | **`34 / 34` passed** (`0` failures/errors/skipped) | Covers `JavaSourceParser` (`enum`, `record`, `@interface`, `import static`), `ZipSecurityValidator`, `PythonAnalysisClient`, live Uvicorn E2E |
| **Python AST, Engine & API** | pytest (`3` suites) | `.\python-service\.venv\Scripts\python.exe -m pytest python-service\tests -v` | **`44 / 44` passed** | Covers Python AST, PEP 420 namespaces, Tarjan SCC, metrics granularity (`INT-1`), dynamic `MAX_IMPACT_HOPS` (`PY-1`), `X-Internal-Token` (`SEC-1`) |
| **Shared Graph Schema** | Python `unittest` | `.\python-service\.venv\Scripts\python.exe -m unittest discover -s shared\graph-schema\tests -v` | **`10 / 10` passed** | Validates Draft 2020-12 schema constraints and sample repository fixture parity |
| **Live Browser E2E** | Playwright Test (`Chrome`) | `npm --prefix tests/e2e run test:e2e` | **`10 / 10` journeys passed** | Full-stack Chromium workflows against isolated FastAPI + Spring Boot + SQLite + Vite |

---

## 2. Automated Browser E2E Coverage (`tests/e2e/codeatlas.e2e.spec.ts`)

1. **Full Navigation & Boot Health:** Verifies `/` through `/settings` render cleanly with live `UP` gateway telemetry and zero `pageerror`, console, or unexpected HTTP `>= 400` responses.
2. **Java Upload & Cytoscape Canvas:** Uploads `java-sample-mini.zip`, confirms `COMPLETED` status and `Java (5)`, opens Architecture Map, and verifies non-zero canvas bounding box and populated nodes/edges.
3. **Python Upload:** Uploads `python-sample-mini.zip` and confirms `COMPLETED` and `Python (5)`.
4. **Mixed Polyglot Upload:** Uploads `mixed-polyglot-mini.zip` and confirms `Java (3)` and `Python (4)`.
5. **Architecture Map Inspector, Filters & `FE-1` Switch:** Selects `py-worker/worker/task_runner.py`, checks coupling & evidence, toggles granularity/language/search filters, and switches active project to `java-sample-mini` with zero stale 404 requests.
6. **Dependency Analysis & Code Metrics (`INT-1`):** Switches `Edge Basis` across `depends_on` (`File nodes`), `calls` (`Function & Method nodes`), and `implements` (`Class & Interface nodes`).
7. **Change Impact Analysis:** Verifies *"Potential Impact Set"* disclaimer, traces `Identifiable.java` across 3 hops (`4` affected components), and expands `Dependency Path Evidence`.
8. **JSON & CSV Exports:** Downloads both reports cleanly and parses JSON (`schema_version === "1.0.0"`, non-empty nodes/edges) and multi-row CSV output.
9. **Project Deletion:** Deletes `python-sample-mini` via modal confirmation and verifies immediate directory removal.
10. **Security Rejection & Recovery:** Verifies client `.zip` guard (`not-a-zip.txt`), server-side Zip Slip rejection (`zip-slip-evil.zip` containing `../evil.java`), user-facing error banner without `pageerror`, and subsequent valid upload recovery.

---

## 3. Hardened Production-Preview Verification (`DEP-1`)

Verified live against the built bundle (`frontend/dist/` served via `vite preview` on `127.0.0.1:4173`), Spring Boot running `SPRING_PROFILES_ACTIVE=prod` (`localhost:8080`, isolated temporary SQLite DB), and FastAPI running on `127.0.0.1:8001` (`ENABLE_API_DOCS=false`, `ALLOW_WORKSPACE_PATH=false`, `INTERNAL_API_TOKEN` enabled):

- `GET http://127.0.0.1:8001/docs` (with `ENABLE_API_DOCS=false`): **HTTP `404`**.
- `POST http://127.0.0.1:8001/internal/analyze` (missing `X-Internal-Token`): **HTTP `401`**.
- `GET http://localhost:8080/health`: **HTTP `200`** (`status: "UP"`, `database: "UP"`, `python_service: "UP"`).
- All 8 dark-theme pages captured cleanly (`0` page errors) into [`docs/screenshots/`](./screenshots/).

---

## 4. Phase 11 Historical Snapshot & Phase 8D–8F Evaluation Update

### 4.1 Historical Phase 11 Snapshot (`2026-11-30`)
Preserved from [`tests/evaluation/historical/nfr2-2026-11-30/`](../tests/evaluation/historical/nfr2-2026-11-30/):
- **Extraction Accuracy:** `92.00%` `depends_on` Precision/Recall/F1 (`TP=23, FP=2, FN=2`) and `90.00%` `imports` Precision/Recall/F1 (`TP=18, FP=2, FN=2`).
- **Cycle Detection (Tarjan SCC):** `100.00%` Precision/Recall/F1 (`8/8` SCCs across 6 cases).
- **Change Impact (Reverse BFS):** `92.31%` Precision, `85.71%` Recall, `88.89%` F1 across 8 controlled & boundary scenarios.
- **Scaling & Memory (`JB-1`):** `20` files (`329.35 ms`, `274.54 MB`), `100` files (`1,591.83 ms`, `282.46 MB`), `300` files (`3,442.83 ms`, `365.27 MB`, `0%` failures).

### 4.2 Phase 8D–8F Seeded Evaluation, Provenance & Usability Status (`2026-12-01`)
Full methodology, provenance manifests, stage timings, raw trial tables, and 6 vector SVG charts (`tests/evaluation/generated/*.svg`) live in [`docs/evaluation-results.md`](./evaluation-results.md) (generated deterministically by [`tests/evaluation/generate_report.py`](../tests/evaluation/generate_report.py) from [`tests/evaluation/results.json`](../tests/evaluation/results.json)):
- **Provenance & Seed:** Executed with `--seed 2026` (`harness_version = "1.2.0"`, `git_commit = "unavailable"`); all `10` datasets (`7` committed `accuracy`/`cycle`/`impact` repositories + `3` synthetic `scalability-only` tiers) verified with SHA-256 per-file and aggregate `manifest_sha256` checksums.
- **Run Completion & Structural Checks:** `16/16` (`100.00%`) runs completed cleanly (`7/7` benchmarks + `9/9` scaling trials), `35/35` (`100.00%`) multi-granularity metrics checks passed, and `7/7` (`100.00%`) JSON/CSV export parity checks passed.
- **Change-Impact Hop & Evidence Parity:** Aggregate `0.9231` Precision / `0.8571` Recall / `0.8889` F1 across 8 scenarios; `12/12` true positives matched exact `hop_distance`, `impact_tier` (`direct` vs. `indirect`), and valid contiguous graph evidence paths (`0` mismatches, `0` invalid/missing paths). Honest boundaries retained for reflection (`Class.forName`), dynamic imports (`importlib`), unannotated local receiver calls, and unused static imports.
- **Scaling & Stage Timings (`seed=2026`, `scalability-only`):** `Small` (`20` files: `338.50 ms` mean upload, `261.64 MB` Peak RSS), `Medium` (`100` files: `1,284.70 ms` mean upload, `284.51 MB` Peak RSS), and `Larger` (`300` files: `3,517.70 ms` mean upload, `376.31 MB` Peak RSS, `83.98%` headroom below `30,000 ms` timeout, `0/9` trial failures). Direct structured log timings distinguish `python_parse_ms` (`1,473.95 ms` mean at 300 files) and `graph_build_ms` (`963.18 ms`) from total `python_analyze_rpc_ms` (`2,507.55 ms`) and `persistence_ms` (`32.34 ms`).
- **Human Usability Evaluation:** Protocol, response template, facilitator checklist, and empty results table prepared in [`docs/usability-test-protocol.md`](./usability-test-protocol.md), [`docs/usability-participant-response-template.md`](./usability-participant-response-template.md), [`docs/usability-facilitator-checklist.md`](./usability-facilitator-checklist.md), and [`docs/usability-results.md`](./usability-results.md). Live human trials remain **`PENDING`** (`0` participants tested; zero synthetic scores fabricated; strictly separate from automated Playwright checks).

### 4.3 Phase 8 Final Regression Verification (`2026-12-01`)
Executed after Phase 8A–8F changes (no `frontend/` source files modified in Phase 8):
- **Java Backend & Integration (`mvn -o -f java-backend\pom.xml test`):** **`35 / 35` passed** (`Failures: 0, Errors: 0, Skipped: 0`, `25.250 s`).
- **Python Service & Evaluation (`pytest tests/evaluation python-service/tests -v`):** **`64 / 64` passed** (`6.75s` — `50` FastAPI/AST/graph-engine + `12` evaluation harness + `2` report generator).
- **Shared Graph Schema (`unittest discover -s shared/graph-schema/tests -v`):** **`10 / 10` passed** (`0.221s`).
- **Frontend (`frontend/` unmodified in Phase 8) & Playwright Browser E2E:** Baseline `typecheck` (`0` errors), Vitest (`30/30`), Vite production build (`1,690` modules), and Playwright E2E (`12/12`) preserved from `NFR-3`.
