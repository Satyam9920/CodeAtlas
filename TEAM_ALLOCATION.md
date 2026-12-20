# CodeAtlas — Four-Member Team Work Allocation

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 12, 17, 19, 20)  
> **Guiding Rule:** Every member owns an engineering workstream with code, automated tests, and documentation — never assign one person documentation only. All four members must understand the Shared Graph Schema and end-to-end architecture for the final viva.

---

## 1. Workstream Ownership Matrix

| Member | Stream | Primary Module Ownership | Core Deliverables |
| :--- | :--- | :--- | :--- |
| **Member 1** | Java Stream | **JavaParser & Java Extraction** (`java-backend/src/.../parser/java/`) | • Java AST visitor using JavaParser.<br>• Extraction of `package`, `file`, `class`, `interface`, `method`, `imports`, `contains`, `inherits`, `implements`, and intra-repo `calls`.<br>• Accurate `start_line`, `end_line`, `evidence_file`, `evidence_line`.<br>• JUnit 5 unit tests against `java-sample-mini` and edge-case fixtures.<br>• Precision/recall labeling for Java evaluation dataset. |
| **Member 2** | Java Stream | **Spring Boot Backend, Security & Integration** (`java-backend/`) | • `POST /api/projects` ZIP upload with OWASP Zip Slip / zip-bomb / quota validation and isolated workspace cleanup.<br>• Project & run lifecycle management + SQLite persistence (`projects`, `analysis_runs`, `nodes`, `edges`, `metrics`).<br>• FastAPI HTTP client orchestration + filtered `/graph`, `/metrics`, `/impact`, `/report` (JSON/CSV) endpoints.<br>• Spring Boot MockMvc / integration tests. |
| **Member 3** | Python Stream | **Python AST Parser & NetworkX Graph Engine** (`python-service/`) | • Python `ast` extractor for `package`/`module`, `file`, `class`, `function`/`method`, `imports` (absolute + relative), `contains`, `inherits`, and intra-repo `calls`.<br>• Cross-language graph merger/normalizer (`depends_on` derivation).<br>• NetworkX SCC cycle detection + path extraction, coupling metrics (`in_degree`, `out_degree`, `in_cycle`), and reverse-BFS change-impact engine.<br>• `pytest` unit/algorithm tests + Python/change-impact evaluation dataset. |
| **Member 4** | Python / Full-Stack Stream | **React Frontend & End-to-End Quality** (`frontend/` & `tests/`) | • React + TypeScript + Vite + Tailwind CSS application.<br>• Cytoscape.js interactive architecture canvas (language/kind styling, granularity toggle, neighborhood focus).<br>• Search, multi-facet filters, node inspector, cycle highlight panel, change-impact hop explorer, and JSON/CSV export UI.<br>• Frontend component tests + end-to-end workflow tests + usability evaluation. |

---

## 2. Shared Responsibilities (All 4 Members)

1. **Shared Graph Schema Sign-Off:** All 4 members review and approve `shared/graph-schema/graph.v1.schema.json` before Phase 2 coding begins. Any schema or API change requires at least one teammate review from the opposite stream (Java $\leftrightarrow$ Python/Frontend).
2. **Sample Repository Creation & Manual Labeling:**
   - Members 1 & 2 curate and manually label Java test fixtures/repositories.
   - Members 3 & 4 curate and manually label Python and mixed-language test fixtures/repositories.
3. **Weekly Integration Checkpoints:** Test the full Java $\to$ FastAPI $\to$ SQLite $\to$ React flow weekly rather than leaving integration to Week 13.
4. **Documentation & Viva Readiness:** Each member documents their own module's design decisions, algorithm logic, and static-analysis limitations, and rehearses explaining both their module and the full system pipeline.

---

## 3. Collaboration Workflow (Git & Branching)

- Single monorepo under `CodeAtlas/` with dedicated folders (`frontend/`, `java-backend/`, `python-service/`, `shared/`, `sample-repositories/`, `docs/`, `tests/`).
- Feature branches named `feat/<member-or-module>/<short-topic>` (e.g., `feat/java-parser/method-calls`, `feat/python-graph/scc-cycles`).
- Small, focused Pull Requests with:
  - Linked issue / acceptance criteria
  - Automated unit/integration tests passing locally
  - At least 1 peer review (mandatory 1 cross-service review for changes touching `shared/` or `API_DOCUMENTATION.md`).
- Never commit `.db` files, `.env` secrets, `node_modules/`, `target/`, `__pycache__/`, or large third-party repositories.
