# CodeAtlas — Final Viva Presentation Deck (16 Slides)

> **Presentation Format:** 16 concise slides (~8–10 min talk + live demo)  
> **Team Placeholders:** `[Member 1]` (JavaParser & Java Extraction) · `[Member 2]` (Spring Boot, Security & Persistence) · `[Member 3]` (Python AST, Normalizer & NetworkX) · `[Member 4]` (React, Cytoscape.js, E2E & Evaluation)

---

### Slide 1 — Title Slide
- **Title:** **CODEATLAS** — *A Cross-Language Software Architecture Intelligence Platform*
- **Tagline:** *"Understand the Structure. Trace the Impact."*
- **Metadata:** `[Team Members]` · `[Faculty Guide]` · `[Department of CSE]` · `[Academic Year]`
- **Visual:** CodeAtlas dark-theme logo + Architecture Map banner ([`01-overview.png`](./screenshots/01-overview.png))
- **Speaker Notes (`[Member 1]`):** Introduce CodeAtlas in one sentence: a deterministic static-analysis and visualization platform turning uploaded Java & Python `.zip` repositories into a unified dependency graph, cycle detector, and Potential Impact Set explorer.

---

### Slide 2 — Problem Statement & Motivation
- Unfamiliar repositories hide implicit coupling, circular dependencies, and multi-hop change blast radii.
- Real teams mix **Java** services with **Python** workers, while existing tools separate ecosystems or require risky build execution.
- Students and maintainers lack one compact visual workspace connecting graph topology directly to source-line evidence.
- **Visual:** Clean 3-column pain-point diagram (Hidden Cycles / Unknown Blast Radius / Polyglot Fragmentation).
- **Speaker Notes (`[Member 1]`):** Emphasize why onboarding without an architecture map causes regression bugs and why CodeAtlas avoids black-box guessing.

---

### Slide 3 — Objectives & Explicit MVP Scope
- **Safe Ingestion:** Validate `.zip` uploads cleanly; never compile or execute untrusted code.
- **Polyglot Extraction:** Parse Java 17 constructs & Python modules (including PEP 420) into one JSON schema.
- **Graph Analytics:** Tarjan SCC cycles, per-granularity coupling metrics, and bounded Reverse-BFS change impact.
- **Explicit Non-Goals:** Not a compiler; does not trace runtime reflection, dynamic imports, or cross-process IPC.
- **Speaker Notes (`[Member 2]`):** Frame MVP discipline upfront so examiners immediately appreciate clear scope boundaries.

---

### Slide 4 — Literature & Existing Tool Comparison
- **IDE Call Hierarchies:** Require heavy local build/SDK setup; single-symbol view only.
- **JDepend / pydeps:** Single-language; package-only or runtime `sys.path` dependent.
- **SonarQube / SciTools Understand:** Rule-centric or heavy commercial installers rather than lightweight zero-execution ZIP analytics.
- **CodeAtlas Gap Filled:** Single cross-language schema (`v1.0.0`), typed multi-granularity edges, and honest quantitative precision/recall benchmarking.
- **Speaker Notes (`[Member 1]`):** Summarize Table 2.1 concisely and transition cleanly to architecture.

---

### Slide 5 — System Architecture (3-Tier Design)
- **Presentation Layer:** React 18 + TypeScript + Vite + Cytoscape.js + Tailwind (`Dark Editorial Tech`).
- **Gateway & Java Analysis:** Spring Boot 3.5.16 (`Java 25`), `ZipSecurityValidator`, `JavaParser 3.26.2`, SQLite JDBC (`WAL`).
- **Python Engine:** FastAPI (`127.0.0.1:8001`), Python `ast`, Normalizer, `NetworkX 3.7`.
- **Visual:** Embed Mermaid 3-tier flowchart from [`SYSTEM_ARCHITECTURE.md`](../SYSTEM_ARCHITECTURE.md).
- **Speaker Notes (`[Member 2]`):** Explain why Spring Boot orchestrates JavaParser natively in JVM while delegating Python AST and NetworkX to FastAPI over HTTP.

---

### Slide 6 — End-to-End Pipeline & Upload Security (`NFR-1` & `SEC-1`)
- **Upload Gate (`ZipSecurityValidator`):** Magic bytes, `25 MB` upload / `100 MB` uncompressed / `100:1` ratio / `5,000` entry caps, symlink rejection, Zip Slip canonical check, guaranteed `finally` cleanup.
- **Internal Hardening (`SEC-1`):** FastAPI binds to `127.0.0.1`, checks constant-time `X-Internal-Token` (`401` without token), disables Swagger when `ENABLE_API_DOCS=false` (`404`), and defaults `ALLOW_WORKSPACE_PATH=false`.
- **Visual:** Sequence diagram from [`docs/architecture.md`](./architecture.md).
- **Speaker Notes (`[Member 2]`):** Highlight OWASP compliance and prove zero execution of `pom.xml`, `setup.py`, or `.py` files.

---

### Slide 7 — Shared Graph Schema & SQLite Storage
- **Schema (`graph.v1.schema.json` Draft 2020-12):**
  - 8 Node Kinds (`project`, `package`, `module`, `file`, `class`, `interface`, `function`, `method`)
  - 6 Typed Edge Kinds (`contains`, `imports`, `inherits`, `implements`, `calls`, `depends_on`) with `evidence_file`, `evidence_line`, and `confidence`.
- **SQLite Normalized Schema (5 Tables):** `projects`, `analysis_runs`, `nodes`, `edges` (`derived_from_json`), `metrics` with `ON DELETE CASCADE`.
- **Visual:** ERD Mermaid diagram from [`docs/architecture.md`](./architecture.md).
- **Speaker Notes (`[Member 3]`):** Explain why keeping edges normalized in SQLite tables enables fast paginated `/graph` filters without deserializing huge JSON blobs.

---

### Slide 8 — Java & Python Static Extractors (`ACC-1` & `ACC-2`)
- **JavaParser (`ACC-1`):** Extracts `class`, `interface`, `enum` (`kind="class"`), `record` (including compact constructors), `@interface`, `import static`, and intra-repo `calls`.
- **Python `ast` (`ACC-2`):** Pure text parsing with syntax-error isolation (`MALFORMED_FILE`) + **PEP 420** namespace packages (`src/` layout & wrapper folders without `__init__.py`).
- **Normalizer:** Deduplicates nodes/edges and derives `file -> file` `depends_on` edges deterministically.
- **Speaker Notes (`[Member 3]`):** Emphasize schema stability: `ACC-1` and `ACC-2` enriched parser fidelity using `metadata` fields without breaking `graph.v1.schema.json`.

---

### Slide 9 — Graph Algorithms & Edge-Kind Granularity (`INT-1`)
- **Tarjan SCC (`cycles.py`):** $O(V + E)$ cycle detection (`nx.strongly_connected_components`) + closed simple cycle paths.
- **Granularity-Aware Metrics (`INT-1`):** Automatically binds `edgeKind` to matching entity granularity (`depends_on` $\to$ `file`; `calls` $\to$ `function`/`method`; `inherits`/`implements` $\to$ `class`/`interface`).
- **Reverse-BFS Change Impact (`PY-1`):** Traverses $G^R$ up to configurable `MAX_IMPACT_HOPS`, returning hop distance and line-level evidence paths labeled **Potential Impact Set**.
- **Visual:** [`04-dependency-cycles.png`](./screenshots/04-dependency-cycles.png) & [`05-code-metrics-calls.png`](./screenshots/05-code-metrics-calls.png).
- **Speaker Notes (`[Member 3]`):** Explain why `INT-1` solved the mismatch between symbol-level edges and file-only metrics.

---

### Slide 10 — Interactive Dashboard Showcase (`Dark Editorial Tech`)
- 8 cohesive workspaces: Overview, Projects, Architecture Map, Dependency Analysis, Change Impact, Code Metrics, Reports, Settings.
- **Architecture Map:** Cytoscape.js layouts (`COSE`, `Hierarchy`, `Grid`, `Circle`), cycle highlights, Node Inspector, and safe cross-project switching (`FE-1`).
- **Portable Exports:** One-click JSON and CSV downloads on `/reports`.
- **Visual:** [`02-projects-upload.png`](./screenshots/02-projects-upload.png), [`03-architecture-map-inspector.png`](./screenshots/03-architecture-map-inspector.png), [`07-reports-export.png`](./screenshots/07-reports-export.png).
- **Speaker Notes (`[Member 4]`):** Briefly showcase UI consistency and transition to live demo / test results.

---

### Slide 11 — Live System Demonstration *(Timed 8–10 Min Demo Checkpoint)*
- **Live Stack:** Hardened FastAPI (`127.0.0.1:8001`) + Spring Boot (`localhost:8080`, `prod`) + Vite Preview (`127.0.0.1:4173`).
- **Demo Highlights:** Upload `java-sample-mini.zip` & `mixed-polyglot-mini.zip` $\to$ inspect Cytoscape graph + `FE-1` switch $\to$ Tarjan cycles $\to$ `Code Metrics` (`depends_on` $\to$ `calls` $\to$ `implements`) $\to$ `Change Impact` evidence $\to$ JSON/CSV export $\to$ Zip Slip error check.
- **Visual:** [`06-change-impact.png`](./screenshots/06-change-impact.png) & [`08-settings-health.png`](./screenshots/08-settings-health.png).
- **Speaker Notes (`[Member 4]`):** Run the scripted flow in [`docs/live-demo-script.md`](./live-demo-script.md).

---

### Slide 12 — Multi-Layer Automated Testing (`NFR-3`)
- **7 Verification Layers (All Passing, `0` Skips/Failures):**
  - TypeScript typecheck: **`0` errors** | Vite prod build: **`1,690` modules** (`< 500 kB` chunks)
  - Frontend Vitest + RTL: **`28 / 28`** passed (`6` suites)
  - Java Maven + JUnit 5: **`34 / 34`** passed (`7` suites, live Uvicorn integration)
  - Python `pytest`: **`44 / 44`** passed (`3` suites)
  - Shared Graph Schema `unittest`: **`10 / 10`** passed
  - Playwright Chrome E2E: **`10 / 10`** user journeys passed against isolated live stack
- **Speaker Notes (`[Member 4]`):** Emphasize how Playwright E2E caught and resolved a real project-switch race condition on `ChangeImpactPage` before freeze.

---

### Slide 13 — Experimental Evaluation: Accuracy (`NFR-2`)
- **Datasets:** 3 controlled polyglot fixtures + 4 committed Java/Python benchmarks with deliberate static boundaries (external OSS downloads skipped for offline reproducibility).
- **Combined Extraction:** **`92.00%`** `depends_on` P/R (`23/2/2`) and **`90.00%`** `imports` P/R (`18/2/2`), meeting the $\ge 90\%$ MVP target.
- **Tarjan SCC Cycles:** **`100.00%`** Precision/Recall/F1 (`8/8` SCCs across 6 cases; `0` FPs on diamond DAG).
- **Change Impact:** **`92.31%`** Precision, **`85.71%`** Recall (`88.89%` F1) across 8 multi-hop scenarios.
- **Speaker Notes (`[Member 4]`):** Emphasize that Precision/Recall `< 1.0` comes from intentional inclusion of reflection, `importlib`, and unused imports—proving honest measurement.

---

### Slide 14 — Experimental Evaluation: Scaling & Memory (`JB-1`)
- **Fixed Test Host:** Windows 11 AMD64, 12 cores, 7.71 GB RAM, JDK 23, Python 3.14.10.
- **3-Tier Synthetic Polyglot Benchmarks (`3` repeats each after warmup, `0%` failures):**
  - **Small (`20` files, `94` nodes):** `329.35 ms` mean | `274.54 MB` combined RSS (`98.72%` timeout headroom)
  - **Medium (`100` files, `462` nodes):** `1,591.83 ms` mean | `282.46 MB` combined RSS (`94.30%` headroom)
  - **Larger (`300` files, `1,382` nodes):** `3,442.83 ms` mean (`4,158.74 ms` max) | `365.27 MB` combined RSS (`86.14%` headroom beneath `30,000 ms`)
- **Speaker Notes (`[Member 2]`):** Justify why synchronous orchestration (`JB-1`) works reliably for MVP scale (`<= 300–1,000` files) without Kubernetes overhead.

---

### Slide 15 — Honest Limitations & Future Work
- **Documented Static Boundaries:** Java reflection (`Class.forName`), Python `importlib.import_module`, unannotated local instance dispatch, cross-language HTTP/queue links, and dead-import FPs.
- **Usability Trials:** 6-task protocol + SUS template ready in `docs/evaluation-plan.md`; live human participant scores remain transparently `Pending live participant session`.
- **Future Work:** Async job queues + PostgreSQL for `2,000+` file monorepos, GitHub URL import, commit diffing, TypeScript/Go extractors, and evidence-grounded AI summaries.
- **Speaker Notes (`[Member 1]`):** Examiners respect transparent engineering awareness over overstated claims.

---

### Slide 16 — Conclusion & Q&A
- **Key Takeaway:** CodeAtlas unifies Java and Python static AST analysis under one schema with verifiable accuracy, security hardening, and clean interactive visualization.
- **Artifacts Ready:** Source code, automated tests (`126` checks/journeys passing + build/typecheck), reproducible benchmarks (`results.json`), screenshots, user manual, and full documentation in [`docs/`](./final-completion-checklist.md).
- **Questions Welcome!**
- **Speaker Notes (`[All Members]`):** Reference [`docs/viva-qa-guide.md`](./viva-qa-guide.md) during Q&A.

---

## Suggested 4-Member Speaker Split

| Presenter | Assigned Slides | Focus Area |
| :--- | :--- | :--- |
| **`[Member 1]`** | Slides 1, 2, 4, 15 | Motivation, Scope, Literature Comparison, JavaParser (`ACC-1`) & Limitations |
| **`[Member 2]`** | Slides 3, 5, 6, 14 | System Architecture, OWASP ZIP Validation, Hardening (`SEC-1`), SQLite & Scaling (`JB-1`) |
| **`[Member 3]`** | Slides 7, 8, 9 | Shared Schema, Python AST + PEP 420 (`ACC-2`), Normalizer, Tarjan SCC, Metrics (`INT-1`) & Impact (`PY-1`) |
| **`[Member 4]`** | Slides 10, 11, 12, 13, 16 | Dark Editorial UI, Live Demo, 7-Layer Testing (`NFR-3`), Accuracy Evaluation (`NFR-2`) & Conclusion |
