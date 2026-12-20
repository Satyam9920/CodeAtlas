# CodeAtlas — Deliverables Checklist & Viva Preparation Guide

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 18, 19, 20)

---

## 1. Department Deliverables Audit Checklist

| Deliverable | Required Contents | Planned Location / Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Synopsis** | Title, abstract, problem, objectives, scope, methodology, stack, expected outcome | Guide Section 18 + `PROJECT_SPEC.md` | Drafted |
| **Literature Survey** | Existing visualization/static-analysis tools, comparison table, gaps | [`docs/final-project-report.md`](./final-project-report.md) (Chapter 2) | Completed (Phase 13) |
| **Design** | Architecture diagram, data flow, use cases, shared schema, API spec, DB design | `SYSTEM_ARCHITECTURE.md`, `docs/architecture.md`, `API_DOCUMENTATION.md`, `DATABASE_DESIGN.md` | Completed |
| **Implementation** | Clean source code, setup instructions, sample projects, `.env.example`, commit history | `frontend/`, `java-backend/`, `python-service/`, `shared/`, [`sample-repositories/zips/`](../sample-repositories/zips/) | Completed (Phases 1–9) |
| **Testing** | Unit/integration/E2E tests, test cases, results, bugs found, limitations | `TESTING_STRATEGY.md`, [`docs/final-testing-report.md`](./final-testing-report.md), `tests/e2e/` | Completed (All 7 Suites + Live Prod Preview) |
| **Evaluation** | Repository list, commit hashes, labeling method, P/R/F1, runtime/memory tables | [`docs/evaluation-plan.md`](./evaluation-plan.md), [`tests/evaluation/results.json`](../tests/evaluation/results.json) | Completed (Metrics Recorded; Live Usability Trials Pending Human Session) |
| **User Documentation** | Prerequisites, startup guide, UI walkthrough, exports, troubleshooting | [`docs/user-manual.md`](./user-manual.md), [`docs/screenshots/`](./screenshots/) | Completed (Phase 12) |
| **Final Report & Checklist** | Submission-ready project report + Master completion & verification matrix | [`docs/final-project-report.md`](./final-project-report.md), [`docs/final-completion-checklist.md`](./final-completion-checklist.md) | Completed (Phase 13) |
| **Final Presentation & Demo** | 16-slide viva presentation deck & timed 8–10 minute live demonstration script | [`docs/presentation-slides.md`](./presentation-slides.md), [`docs/live-demo-script.md`](./live-demo-script.md) | Completed (Phase 13) |
| **Viva Readiness** | Defense Q&A bank grounded in architecture, algorithms, schema, security & benchmarks | [`docs/viva-qa-guide.md`](./viva-qa-guide.md) | Complete (`24` Q&As Ready; Team Rehearsal Optional) |

---

## 2. Core Viva Questions & Prepared Technical Answers

1. **What is the core contribution of CodeAtlas?**  
   A deterministic cross-language static-analysis pipeline that normalizes Java (JavaParser) and Python (`ast`) into one shared typed dependency graph, enabling unified cycle detection, coupling metrics, interactive exploration, and traceable change-impact estimation.
2. **Why choose JavaParser and Python `ast` instead of one regex/tree-sitter parser?**  
   Language-native AST parsers provide accurate syntactic structures (package/module resolution, inheritance, scopes, line ranges) while keeping both streams cleanly normalized via our versioned JSON schema.
3. **Is CodeAtlas a compiler?**  
   No. It performs selected deterministic static source analysis on source files treated as untrusted data; it does not compile, execute, or guarantee full semantic resolution.
4. **How are circular dependencies detected?**  
   By building a directed graph over a specific dependency edge projection (e.g., `depends_on` or `imports`) in NetworkX and running Tarjan's Strongly Connected Components (SCC) algorithm (`nx.strongly_connected_components`), flagging SCCs with $>1$ node or self-loops ($u \to u$) and extracting concrete cycle paths.
5. **How is change impact calculated?**  
   By reversing directed dependency edges ($G^R$) and running bounded Breadth-First Search (BFS) up to `maxHops` from the selected entity, returning reachable dependents with hop distances and shortest evidence paths as a **Potential Impact Set**.
6. **Can the system resolve every method call or dependency?**  
   No. Reflection, dynamic dispatch, Python monkey-patching, dynamic imports, and build-time generated code may remain unresolved. CodeAtlas documents and surfaces these limitations rather than fabricating certainty.
7. **How is accuracy validated?**  
   Against manually labeled ground-truth dependencies and controlled cyclic/impact fixtures, reporting Precision, Recall, and F1 broken down by language and relationship type, alongside runtime/memory benchmarks.
8. **Why not use an LLM / AI for everything?**  
   Deterministic parsers and graph algorithms are reproducible, testable, fast, and traceable to exact file/line evidence. Any future AI explanation layer would only summarize deterministic evidence, never replace it.
