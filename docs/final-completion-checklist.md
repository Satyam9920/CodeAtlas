# CodeAtlas — Master Final-Year Submission & Readiness Checklist

> **Project Root:** `C:\Users\satya\OneDrive\Desktop\CodeAtlas`  
> **Verification Baseline:** Phase 13 Complete (`2026-11-30`) — All 7 automated test layers + live hardened production preview + Phase 11 benchmarks verified.

---

## 1. Functional & Non-Functional Requirements Traceability

| Requirement ID | Specification Summary | Primary Code / Evidence Location | Verified Status |
| :--- | :--- | :--- | :---: |
| **`MVP-1`** | Secure `.zip` upload, catalog & run lifecycle | `java-backend/.../security/ZipSecurityValidator.java`, `service/ProjectService.java` | **Complete** (`ZipSecurityValidatorTest`, E2E #2–4, #10) |
| **`MVP-2`** | Java AST extraction (`class`, `interface`, `enum`, `record`, `@interface`, `import static`, `calls`) | `java-backend/.../parser/java/JavaSourceParser.java`, `JavaRelationshipExtractor.java` | **Complete** (`JavaSourceParserTest` 7/7, `ACC-1`) |
| **`MVP-3`** | Python AST extraction + PEP 420 namespace packages (`src/` layouts) | `python-service/app/parsers/python_ast_parser.py`, `symbol_index.py` | **Complete** (`test_python_ast_parser.py`, `ACC-2`) |
| **`MVP-4`** | Shared JSON Graph Schema v1.0.0 & cross-language normalizer (`depends_on`) | `shared/graph-schema/graph.v1.schema.json`, `python-service/app/graph/normalizer.py` | **Complete** (`test_graph_schema.py` 10/10) |
| **`MVP-5`** | Interactive Cytoscape.js UI, filters, search, node inspector | `frontend/src/pages/ArchitectureMapPage.tsx`, `CytoscapeGraphCanvas.tsx`, `NodeInspectorPanel.tsx` | **Complete** (`FE-1`, Vitest + E2E #5) |
| **`MVP-6`** | Tarjan SCC cycles & multi-granularity coupling metrics | `python-service/app/graph/cycles.py`, `metrics.py`, `GraphPersistenceService.java` | **Complete** (`INT-1`, `100%` SCC F1, E2E #6) |
| **`MVP-7`** | Bounded Reverse-BFS Potential Impact Set + path evidence | `python-service/app/graph/impact.py`, `frontend/src/pages/ChangeImpactPage.tsx` | **Complete** (`PY-1`, `88.89%` F1, E2E #7) |
| **`MVP-8`** | JSON & CSV report previews and portable downloads | `GraphPersistenceService.java`, `frontend/src/pages/ReportsPage.tsx` | **Complete** (E2E #8, `metricsAndReports.test.tsx`) |
| **`NFR-1` & `SEC-1`** | OWASP ZIP controls, zero execution, `X-Internal-Token`, `ENABLE_API_DOCS=false`, `ALLOW_WORKSPACE_PATH=false` | `ZipSecurityValidator.java`, `python-service/app/api/routes.py`, `PythonAnalysisClient.java` | **Complete** (Hardened prod `/docs` 404, `/internal/*` 401, Zip Slip 400) |
| **`NFR-2` & `JB-1`** | Quantitative accuracy (P/R/F1) & scaling latency/memory benchmarks | `tests/evaluation/run_evaluation.py`, `tests/evaluation/results.json`, `docs/evaluation-plan.md` | **Complete** (`92.0%` `depends_on` P/R, `3.44 s` @ 300 files) |
| **`NFR-3`** | Multi-layer unit, integration & live browser E2E testing | `tests/e2e/codeatlas.e2e.spec.ts`, `docs/final-testing-report.md` | **Complete** (All 7 layers passing) |
| **`DEP-1`** | Production profiles, `.env.example` hygiene, user manual, screenshots, zero stale paths | `application-prod.properties`, `docs/deployment.md`, `docs/user-manual.md`, `docs/screenshots/` | **Complete** (Phase 12) |

---

## 2. Final-Year Project Guide Section 19 Deliverables Audit

| Deliverable | Deliverable File(s) | Status |
| :--- | :--- | :---: |
| **Synopsis & Project Spec** | [`PROJECT_SPEC.md`](../PROJECT_SPEC.md), Guide Section 18 | **Complete** |
| **Literature Survey & Final Report** | [`docs/final-project-report.md`](./final-project-report.md) | **Complete** |
| **System Design, API, DB & Mermaid Diagrams** | [`SYSTEM_ARCHITECTURE.md`](../SYSTEM_ARCHITECTURE.md), [`docs/architecture.md`](./architecture.md), [`API_DOCUMENTATION.md`](../API_DOCUMENTATION.md), [`DATABASE_DESIGN.md`](../DATABASE_DESIGN.md) | **Complete** |
| **Implementation & Frozen Demo Archives** | `frontend/`, `java-backend/`, `python-service/`, `shared/`, [`sample-repositories/zips/`](../sample-repositories/zips/) | **Complete** |
| **Consolidated Testing Evidence** | [`TESTING_STRATEGY.md`](../TESTING_STRATEGY.md), [`docs/final-testing-report.md`](./final-testing-report.md), [`tests/e2e/`](../tests/e2e/) | **Complete** |
| **Experimental Evaluation & Benchmarks** | [`docs/evaluation-plan.md`](./evaluation-plan.md), [`tests/evaluation/run_evaluation.py`](../tests/evaluation/run_evaluation.py), [`tests/evaluation/results.json`](../tests/evaluation/results.json) | **Complete** *(Usability trials intentionally `Pending live participant session`)* |
| **User Manual, Deployment & Screenshots** | [`docs/user-manual.md`](./user-manual.md), [`docs/deployment.md`](./deployment.md), [`docs/screenshots/`](./screenshots/) (`8` PNGs) | **Complete** |
| **Presentation Slides & Timed Live Demo Script** | [`docs/presentation-slides.md`](./presentation-slides.md), [`docs/live-demo-script.md`](./live-demo-script.md) | **Complete** |
| **Viva Defense Q&A & Checklist** | [`docs/viva-qa-guide.md`](./viva-qa-guide.md), [`docs/viva-and-deliverables.md`](./viva-and-deliverables.md) | **Complete** |

---

## 3. Manual Student Actions Before University Submission

- `[Manual Action Before Submission]` **Fill Personal & Institutional Metadata:** Replace `[Member 1..4 Name — Enrollment/Roll No.]`, `[Faculty Guide Name]`, `[Department & University]`, and `[Academic Year]` placeholders in [`docs/final-project-report.md`](./final-project-report.md) and [`docs/presentation-slides.md`](./presentation-slides.md).
- `[Manual Action Before Submission]` **Format Export (If Required by Department):** Export [`docs/final-project-report.md`](./final-project-report.md) to the university's DOCX/PDF template and transfer [`docs/presentation-slides.md`](./presentation-slides.md) (with the 8 screenshots in [`docs/screenshots/`](./screenshots/)) into your PPTX/Google Slides deck.
- `[Optional Manual Action Before Viva]` **Live Usability Participant Session (`N = 3–5`):** Run tasks `U1`–`U6` in Section 5 of [`docs/evaluation-plan.md`](./evaluation-plan.md) with classmates/reviewers and record real observed times, errors, and SUS scores (never invent scores).
- `[Team Rehearsal]` Conduct one dry-run of [`docs/live-demo-script.md`](./live-demo-script.md) and [`docs/viva-qa-guide.md`](./viva-qa-guide.md) across all 4 presenters.
