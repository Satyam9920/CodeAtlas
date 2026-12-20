# CODEATLAS: A Cross-Language Software Architecture Intelligence Platform

## B.Tech Computer Science & Engineering — Final-Year Major Project Report

---

### Project Submission Metadata

| Field | Details |
| :--- | :--- |
| **Project Title** | **CodeAtlas** — *Understand the Structure. Trace the Impact.* |
| **Project Type** | Final-Year B.Tech Computer Science & Engineering Major Project (4-Member Team) |
| **Team Members** | `[Member 1 Name — Enrollment/Roll No.]` · `[Member 2 Name — Enrollment/Roll No.]` · `[Member 3 Name — Enrollment/Roll No.]` · `[Member 4 Name — Enrollment/Roll No.]` |
| **Faculty Guide** | `[Faculty Guide Name, Designation]` |
| **Department & Institution** | `[Department of Computer Science & Engineering, University / Institute Name]` |
| **Academic Year** | `[2026–2027]` |
| **Repository Root** | `C:\Users\satya\OneDrive\Desktop\CodeAtlas` |
| **Schema Version** | `1.0.0` (JSON Schema Draft 2020-12) |

---

## Abstract

Software engineers and students onboarding onto unfamiliar multi-language repositories spend substantial time tracing package boundaries, hidden dependency cycles, and change blast radii across source files. Existing linters, IDE navigation tools, and commercial quality platforms either focus primarily on single-language lint diagnostics, demand full build execution, or treat architectural relationships separately per language ecosystem.

**CodeAtlas** is a deterministic, zero-execution static-analysis and interactive software architecture intelligence platform for **Java** and **Python** repositories. Users upload a `.zip` archive through a React dashboard backed by a hardened **Spring Boot** gateway and **SQLite** database. Spring Boot enforces archive security checks (`ZipSecurityValidator`), extracts Java structural entities and relationships via **JavaParser**, and orchestrates **FastAPI** and Python's built-in **`ast`** parser (supporting traditional `__init__.py` packages and **PEP 420** namespace layouts) alongside **NetworkX** graph analytics. Both language streams normalize cleanly into a shared, versioned schema (`graph.v1.schema.json`) linking physical files, packages/modules, types, functions, and methods via typed relationships (`contains`, `imports`, `inherits`, `implements`, `calls`, and derived `depends_on`), each grounded in exact file paths and line numbers.

Experimental verification across all seven automated test layers (`34/34` Java JUnit 5, `44/44` Python pytest, `10/10` schema unittest, `28/28` frontend Vitest, TypeScript typecheck, production Vite bundle, and `10/10` live Playwright browser E2E journeys) and controlled/boundary evaluation benchmarks demonstrates **`92.00%`** Precision/Recall/F1 on normalized `depends_on` edges, **`100.00%`** Precision/Recall/F1 across 8 Strongly Connected Component (SCC) cycle benchmarks, **`92.31%`** Precision / **`85.71%`** Recall (`88.89%` F1) on Reverse-BFS Potential Impact Sets, and **`0.0%`** failure rates up to 300-file polyglot repositories (`3.44 s` mean latency, `365.27 MB` combined RSS). Equally important, CodeAtlas surfaces explicit static-analysis boundaries rather than guessing dynamic reflection, `importlib`, or cross-process IPC runtime links.

**Keywords:** Static Program Analysis, Cross-Language Dependency Graph, JavaParser, Python `ast`, PEP 420, Strongly Connected Components, Change-Impact Analysis, NetworkX, Cytoscape.js, Secure ZIP Processing.

---

## Table of Contents

1. [Chapter 1 — Introduction, Motivation & Scope](#chapter-1--introduction-motivation--scope)
2. [Chapter 2 — Literature Survey & Comparative Analysis](#chapter-2--literature-survey--comparative-analysis)
3. [Chapter 3 — System Architecture & Shared Data Model](#chapter-3--system-architecture--shared-data-model)
4. [Chapter 4 — Implementation Details & Core Algorithms](#chapter-4--implementation-details--core-algorithms)
5. [Chapter 5 — Testing Verification & Experimental Evaluation](#chapter-5--testing-verification--experimental-evaluation)
6. [Chapter 6 — Honest Limitations, Security Boundaries & Future Scope](#chapter-6--honest-limitations-security-boundaries--future-scope)
7. [Chapter 7 — Conclusion & References](#chapter-7--conclusion--references)

---

## Chapter 1 — Introduction, Motivation & Scope

### 1.1 Background & Problem Statement
Modern student and industry software systems increasingly span multiple programming languages—commonly pairing a strongly typed JVM service layer (Java) with Python data processing, analytics, or automation workers. When engineers modify core interfaces or utilities without an up-to-date architectural model, tightly coupled circular dependencies and unexpected downstream breakages routinely occur.

**Problem Statement:** Design and implement a deterministic web platform that safely ingests untrusted Java and Python source archives without compilation or code execution, extracts structural code entities and typed relationships into one shared graph schema, detects circular dependencies and coupling metrics, estimates traceable potential change impact, and visualizes results interactively with portable JSON/CSV exports.

### 1.2 Objectives
1. **Safe Archive Ingestion (`MVP-1` / `NFR-1`):** Reject Zip Slip path traversals, symlinks, zip bombs, oversized files, and non-ZIP uploads while cleaning isolated temporary workspaces unconditionally.
2. **Cross-Language AST Extraction (`MVP-2`, `MVP-3`, `ACC-1`, `ACC-2`):** Parse Java (`class`, `interface`, `enum`, `record`, `@interface`, `import static`) and Python (`module`, traditional & PEP 420 namespace `package`, `class`, `function`, `method`) purely as text data.
3. **Unified Graph Normalization (`MVP-4`):** Preserve raw typed AST edges alongside derived file-level `depends_on` dependency projections backed by exact file/line evidence.
4. **Graph Analytics (`MVP-6`, `MVP-7`, `INT-1`):** Detect Tarjan SCC circular dependencies, compute per-granularity coupling metrics (`in_degree`, `out_degree`, `in_cycle`), and trace Reverse-BFS change impact clearly labeled as a **Potential Impact Set**.
5. **Interactive Exploration & Export (`MVP-5`, `MVP-8`):** Provide search, multi-facet filtering, Cytoscape.js visualization, node inspection, and reproducible JSON/CSV reports.
6. **Empirical Defense (`NFR-2`, `NFR-3`):** Validate every feature via automated unit, integration, browser E2E, and quantitative precision/recall/scaling benchmarks.

### 1.3 MVP Scope vs. Explicit Non-Goals
- **In Scope (Completed MVP):** `.zip` upload security validation, Java + Python AST extraction, unified JSON Schema Draft 2020-12 contract, SQLite 5-table relational persistence, multi-granularity metrics, SCC cycles, bounded Reverse-BFS change impact, React + Cytoscape.js dashboard, JSON/CSV exports, internal token hardening (`SEC-1`).
- **Explicit Non-Goals (Out of MVP Scope):** Executing uploaded builds (`mvn`, `pip`, `setup.py`), full compiler-grade runtime verification, dynamic reflection/metaprogramming synthesis, automated code refactoring, mandatory AI/LLM code generation, and stretch integrations (GitHub URL ingestion, commit diffing, PostgreSQL migration, asynchronous job queues).

---

## Chapter 2 — Literature Survey & Comparative Analysis

Static dependency analysis builds on foundational graph algorithms—notably Tarjan's $O(V + E)$ linear-time Strongly Connected Components (SCC) algorithm (Tarjan, 1972)—combined with language-specific Abstract Syntax Tree (AST) toolkits (`JavaParser` for JVM source syntax and Python's standard-library `ast` module supporting PEP 420 namespace packages). Table 2.1 compares representative existing engineering tools against CodeAtlas's target scope.

### Table 2.1 — Comparative Evaluation Against Existing Tools & Approaches

| Tool / Approach | Multi-Language Unified Graph (Java + Python) | Zero-Execution Untrusted `.zip` Upload | Typed Edge Granularity (`depends_on`, `imports`, `inherits`, `calls`) | Built-in Tarjan SCC + Concrete Cycle Path | Traceable Reverse-BFS Potential Impact + Disclaimers | Interactive Browser Map + Portable JSON/CSV |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **IDE Call Hierarchy** *(e.g., IntelliJ / VS Code)* | Partial (per-project workspace config, requires build/SDK setup) | No (expects local trusted checkout & compiler index) | Good within one language | Limited (no cross-file architectural SCC overview) | Manual caller traversal (no hop-depth radius view) | Desktop IDE UI only (no lightweight JSON/CSV report) |
| **Single-Language Tools** *(JDepend / pydeps)* | No (Java bytecode only or Python import tree only) | Typically runs against local `.class` or live `sys.path` import | File/package level (`imports` / package coupling) | JDepend cycles; pydeps import cycles | Not designed for multi-hop reverse blast radius | Static Dot/SVG outputs or CLI text |
| **Commercial Analyzers** *(Understand / SciTools)* | Yes (broad multi-language commercial suite) | Desktop installer; project configuration heavy | High (rich symbol database) | Available in enterprise visualizations | Available via custom scripts/UI | Commercial license; heavy setup for academic demos |
| **CI Quality Platforms** *(SonarQube)* | Multi-language rule scanning (separate language analyzers) | Usually invoked inside build pipelines (`mvn sonar:sonar`) | Issue/complexity focused rather than unified entity graph | Deprecated/limited dependency-cycle views | Not focused on interactive reverse-BFS change impact | Heavy server footprint; no simple single-ZIP browser explorer |
| **CodeAtlas (Proposed & Implemented)** | **Yes — single JSON Schema v1.0.0 unifying Java & Python** | **Yes — OWASP-hardened `.zip` validator + zero code execution** | **Yes — 6 explicit edge kinds across file & symbol nodes** | **Yes — NetworkX Tarjan SCC + concrete closed paths** | **Yes — Bounded Reverse BFS + line evidence + explicit disclaimer** | **Yes — React + Cytoscape.js Dark Editorial UI + JSON/CSV** |

### Summary of Identified Research & Pedagogical Gap
Most lightweight academic tools collapse dependencies into generic module pairs or require executing untrusted `pom.xml`/`setup.py` manifests, while enterprise analyzers require heavy setup and obscure how static approximations behave under reflection or dynamic imports. CodeAtlas fills this gap cleanly by enforcing **one shared schema**, **zero-execution AST parsing**, **explicit edge-kind separation (`INT-1`)**, and **empirical precision/recall benchmarking (`NFR-2`)** including honest negative cases.

---

## Chapter 3 — System Architecture & Shared Data Model

### 3.1 Three-Tier Modular Service Architecture
CodeAtlas separates user-facing gateway responsibilities and Java AST parsing from Python AST parsing and NetworkX graph computation:

```mermaid
flowchart TB
    Browser["Browser UI (React 18 + TS + Cytoscape.js)<br/>Vite Build / Preview · Tailwind CSS"]
    Gateway["Spring Boot API Gateway (Java 17+ / JDK 23)<br/>ZipSecurityValidator · Project/Run Lifecycle<br/>JavaParser AST · Persistence & CSV/JSON Exports"]
    PyEngine["FastAPI Python Engine (127.0.0.1:8001)<br/>Python ast + PEP 420 · Graph Normalizer<br/>NetworkX SCC Cycles · Metrics · Reverse BFS"]
    SQLite[("SQLite Database (WAL + Foreign Keys)<br/>projects · analysis_runs · nodes · edges · metrics")]

    Browser -->|"REST JSON + Multipart ZIP (/api/**, /health)"| Gateway
    Gateway -->|"Internal HTTP + X-Internal-Token (/internal/*)"| PyEngine
    Gateway <-->|"JDBC / Prepared SQL"| SQLite
```

*Architecture Rationale:* Running `JavaParser` natively on the JVM and Python `ast` + `NetworkX` natively in Python avoids fragile JNI/subprocess wrappers while isolating untrusted archive handling inside Spring Boot's gateway perimeter. Synchronous execution (`JB-1`) avoids distributed broker/Kubernetes overhead while preserving strict per-request timeouts (`PYTHON_SERVICE_TIMEOUT_MS = 30,000 ms`).

### 3.2 End-to-End Upload & Analysis Data Flow

```mermaid
sequenceDiagram
    actor U as User Browser
    participant FE as React SPA (dist / Vite)
    participant SB as Spring Boot (:8080)
    participant FA as FastAPI + NetworkX (127.0.0.1:8001)
    participant DB as SQLite DB

    U->>FE: Upload repository.zip
    FE->>SB: POST /api/projects (multipart/form-data)
    SB->>SB: ZipSecurityValidator -> Isolated UUID Workspace
    SB->>DB: Insert project & analysis_run (RUNNING)
    SB->>SB: JavaParser AST extraction (.java files)
    SB->>FA: POST /internal/analyze (X-Internal-Token, python_files, java_graph)
    FA->>FA: Python ast (data-only, PEP 420) + Normalizer + NetworkX SCC & Metrics
    FA-->>SB: Unified Graph, Cycles, Coupling Metrics & Diagnostics
    SB->>DB: Transactional save (nodes, edges, metrics) -> COMPLETED
    SB->>SB: Delete workspace in finally block
    SB-->>FE: 201 Created (project_id, run_id, summary_counts)
```

### 3.3 Shared Graph Schema (`graph.v1.schema.json`) & SQLite Persistence
Every parser and API response validates strictly against JSON Schema Draft 2020-12 ([`shared/graph-schema/graph.v1.schema.json`](../shared/graph-schema/graph.v1.schema.json)):
- **8 Node Kinds:** `project`, `package`, `module`, `file`, `class` (including Java `enum`/`record` via `metadata.declaration_kind`), `interface` (including `@interface`), `function`, `method`.
- **6 Typed Edge Kinds:** `contains`, `imports`, `inherits`, `implements`, `calls`, `depends_on` (each recording `evidence_file`, `evidence_line`, `confidence`, and `derived_from` provenance).
- **5 Normalized SQLite Tables (`schema.sql`):** `projects`, `analysis_runs`, `nodes`, `edges` (with `derived_from_json`), and `metrics` configured with `PRAGMA foreign_keys = ON` (cascade deletes) and WAL mode.

---

## Chapter 4 — Implementation Details & Core Algorithms

### 4.1 Security-First ZIP Validation (`ZipSecurityValidator` & `SEC-1`)
1. **Archive Validation:** Verifies `.zip` extension, non-empty size, ZIP magic bytes (`50 4B 03 04`), compressed upload cap (`25 MB`), max entry count (`5,000`), entry-level Zip Slip traversal guards (`!resolved.startsWith(workspaceRoot)`), symlink rejection, duplicate entry detection, streaming uncompressed size/compression ratio caps (`100 MB` / `100:1`), single-file limit (`2 MB`), and guaranteed `finally` deletion of the temporary workspace.
2. **Internal Service Hardening (`SEC-1`):** FastAPI binds to loopback (`127.0.0.1:8001`), enforces `X-Internal-Token` via constant-time `hmac.compare_digest` across all `/internal/*` endpoints when `INTERNAL_API_TOKEN` is set, keeps `ALLOW_WORKSPACE_PATH=false` by default (strictly confining directory paths under `ALLOWED_WORKSPACE_ROOT` when enabled), and disables `/docs`, `/redoc`, and `/openapi.json` when `ENABLE_API_DOCS=false`.

### 4.2 JavaParser & Python AST Extractors (`ACC-1` & `ACC-2`)
- **Java (`JavaSourceParser`, `JavaSymbolIndex`, `JavaRelationshipExtractor`):** Performs Pass 1 indexing across all `TypeDeclaration<?>` nodes (`ClassOrInterfaceDeclaration`, `EnumDeclaration`, `RecordDeclaration` with compact constructors, and `AnnotationDeclaration`) and Pass 2 extraction of `imports` (including `import static`), `inherits`, `implements`, and intra-repo `calls` resolved via JavaParser's symbol solver + deterministic local-type fallback.
- **Python (`PythonSourceParser`, `PythonSymbolIndex`):** Reads UTF-8 text purely with `ast.parse()` (never `exec`, `eval`, or runtime `import`), resolving both traditional `__init__.py` packages and **PEP 420** namespace packages (`metadata.namespace_package = true`, stopping cleanly at workspace roots, `src/` source containers, and non-identifier wrapper directories like `py-worker/`), relative imports, inheritance, and multi-segment dotted calls while isolating `SyntaxError` files via `MALFORMED_FILE` diagnostics.

### 4.3 Graph Normalization, Tarjan SCC Cycles, Metrics & Reverse BFS
- **Normalization (`normalizer.py`):** Merges Java and Python nodes onto one `project::<id>` root, validates uniqueness/conflicts, deduplicates edges, and derives distinct `file`-to-`file` `depends_on` projections strictly from intra-repo `imports`, `inherits`, `implements`, and `calls` (never `contains`).
- **Tarjan SCC Cycle Detection (`cycles.py`):** Builds a deduplicated `networkx.DiGraph` per dependency projection and runs `nx.strongly_connected_components(G)` in $O(V + E)$ time, flagging SCCs with $|V_{\text{scc}}| > 1$ or self-loops ($u \to u$) and reconstructing deterministic closed cycle paths.
- **Edge-Kind Granularity Metrics (`metrics.py`, `INT-1`):** Dynamically selects canonical entity types per edge basis (`depends_on` $\to$ `file`; `imports` $\to$ `file`, `package`, `class`, `interface`, `function`; `inherits`/`implements` $\to$ `class`, `interface`; `calls` $\to$ `function`, `method`) and validates invalid edge kinds (`400 INVALID_EDGE_KIND` on `contains`).
- **Reverse-BFS Change Impact (`impact.py`, `PY-1`):** Computes reachable dependents on $G^R$ up to bounded `max_hops` (enforced dynamically by `MAX_IMPACT_HOPS`), tagging every response explicitly as **Potential Impact Set** with shortest evidence steps.

### 4.4 Frontend Visualization Showcase (Captured Live in Production Preview)

| Overview Dashboard | Projects Upload & Run History |
| :---: | :---: |
| ![Overview](./screenshots/01-overview.png) | ![Projects](./screenshots/02-projects-upload.png) |
| **Architecture Map & Node Inspector** | **Dependency Analysis & SCC Cycles** |
| ![Architecture Map](./screenshots/03-architecture-map-inspector.png) | ![Dependency Analysis](./screenshots/04-dependency-cycles.png) |
| **Code Metrics (`calls` Granularity)** | **Change Impact Potential Impact Set** |
| ![Code Metrics](./screenshots/05-code-metrics-calls.png) | ![Change Impact](./screenshots/06-change-impact.png) |
| **Reports Preview & JSON/CSV Export** | **Settings & Live Service Telemetry** |
| ![Reports](./screenshots/07-reports-export.png) | ![Settings](./screenshots/08-settings-health.png) |

---

## Chapter 5 — Testing Verification & Experimental Evaluation

All test and benchmark results below are taken verbatim from [`docs/final-testing-report.md`](./final-testing-report.md) and [`tests/evaluation/results.json`](../tests/evaluation/results.json), executed in a fixed host environment (`Windows-11-10.0.26300-SP0 AMD64`, `12` logical cores, `7.71 GB` RAM, Oracle JDK `23`, Maven `3.9.9`, Python `3.14.10`, FastAPI `0.165.0`, NetworkX `3.7`, Node.js `v24.11.1`, Google Chrome).

### 5.1 Seven-Layer Automated Verification Summary

| Verification Layer | Tooling | Measured Outcome |
| :--- | :--- | :--- |
| Frontend Typecheck | `tsc -b --noEmit` | **`0` errors** |
| Frontend Prod Build | `tsc -b && vite build` | **`1,690` modules built cleanly** (`react-vendor`, `graph-vendor`, `ui-vendor` `< 500 kB`) |
| Frontend Unit & UI Tests | Vitest + React Testing Library | **`28 / 28` tests passing** (`6/6` files) |
| Java Backend & Integration | Maven + JUnit 5 (with live Uvicorn) | **`34 / 34` tests passing** (`0` failures/errors/skipped) |
| Python AST, Engine & API | `pytest` | **`44 / 44` tests passing** |
| Shared Graph Schema | Python `unittest` | **`10 / 10` tests passing** |
| Live Browser E2E (`NFR-3`) | Playwright Test (`Chrome`, real stack + SQLite) | **`10 / 10` critical user journeys passed** |
| Hardened Production Preview | `vite preview` + `prod` Spring Boot + FastAPI | `/docs` **`404`**, missing `X-Internal-Token` **`401`**, `/health` **`UP`**, `0` page errors |

### 5.2 Quantitative Extraction, Cycle & Change-Impact Accuracy (`NFR-2`)
External unpinned GitHub repository downloads were intentionally skipped for offline reproducibility; instead, CodeAtlas evaluated 3 manually labeled controlled fixtures (`java-sample-mini`, `python-sample-mini`, `mixed-polyglot-mini`) and 4 committed multi-file Java/Python benchmarks (`java17-orders-bench`, `python-pep420-bench`, `cycle-suite-bench`, `acyclic-dag-mini`) containing intentional static-boundary stress cases:

| Evaluation Metric | TP | FP | FN | Precision | Recall | F1 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Extraction — Java (`imports`)** | 8 | 1 | 1 | `88.89%` | `88.89%` | `0.8889` |
| **Extraction — Java (`depends_on`)** | 11 | 1 | 1 | `91.67%` | `91.67%` | `0.9167` |
| **Extraction — Python (`imports`)** | 6 | 1 | 1 | `85.71%` | `85.71%` | `0.8571` |
| **Extraction — Python (`calls`)** | 7 | 0 | 1 | `100.00%` | `87.50%` | `0.9333` |
| **Extraction — Python (`depends_on`)** | 6 | 1 | 1 | `85.71%` | `85.71%` | `0.8571` |
| **Extraction — Mixed (`depends_on`, `imports`, `inherits`, `calls`)** | 19 | 0 | 0 | `100.00%` | `100.00%` | `1.0000` |
| **Combined Extraction (`imports` across all suites)** | **18** | **2** | **2** | **`90.00%`** | **`90.00%`** | **`0.9000`** |
| **Combined Extraction (`depends_on` across all suites)** | **23** | **2** | **2** | **`92.00%`** | **`92.00%`** | **`0.9200`** |
| **Cycle Detection (Tarjan SCC — 6 cases, 8 SCCs)** | **8** | **0** | **0** | **`100.00%`** | **`100.00%`** | **`1.0000`** |
| **Change-Impact Analysis (8 scenarios, `1..6` hops)** | **12** | **1** | **2** | **`92.31%`** | **`85.71%`** | **`0.8889`** |

### 5.3 Performance & Scaling Benchmark (`JB-1`)

| Tier | Files (`Java / Py`) | LOC | Nodes / Edges / Cycles | Upload+Analyze Mean (Min–Max) | Combined Peak RSS (`Java + Python`) | Failures | Timeout Headroom (`30 s`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Small** | `20` (`10 / 10`) | `257` | `94 / 144 / 2` | **`329.35 ms`** (`270.89–384.83`) | `274.54 MB` (`198.64 + 75.90`) | `0 / 3` (`0.0%`) | `98.72%` |
| **Medium** | `100` (`50 / 50`) | `1,313` | `462 / 740 / 10` | **`1,591.83 ms`** (`1,474.20–1,708.93`) | `282.46 MB` (`202.38 + 80.08`) | `0 / 3` (`0.0%`) | `94.30%` |
| **Larger** | `300` (`150 / 150`) | `3,953` | `1,382 / 2,230 / 30` | **`3,442.83 ms`** (`2,769.57–4,158.74`) | `365.27 MB` (`273.73 + 91.54`) | `0 / 3` (`0.0%`) | `86.14%` |

### 5.4 Usability Evaluation Status
A standardized 6-task unassisted evaluation protocol (`U1`–`U6`) and System Usability Scale (SUS) rubric are defined in [`docs/evaluation-plan.md`](./evaluation-plan.md). In strict adherence to empirical hygiene, human participant data is **not fabricated** and remains transparently marked **`Pending live participant session`**.

---

## Chapter 6 — Honest Limitations, Security Boundaries & Future Scope

1. **Reflection & Dynamic Imports (FN):** Calls such as Java `Class.forName("com.bench.service.LateFeeRule")` and Python `importlib.import_module("shop.common.dynamic_plugin")` rely on runtime string resolution and cannot be statically traced without executing untrusted code.
2. **Unannotated Local Receiver Calls in Python (FN):** In `python-pep420-bench`, assigning an unannotated local instance (`rule = pricing.DiscountRule()`) captured the constructor call (`DiscountRule`) cleanly while missing the subsequent `rule.compute_total(amount)` call (`calls` recall `87.50%`) because local dataflow inference is intentionally conservative.
3. **Cross-Language Process/HTTP Links (FN):** Static AST analysis treats Java and Python trees inside one shared project graph without inferring implicit runtime REST/queue contracts across services.
4. **Dead / Unused Imports (Conservative FP):** Unused imports (`CheckoutService.java -> UnusedHelper.java`, `runner.py -> audit_stub.py`) produce static `imports` and `depends_on` edges that conservatively appear in Potential Impact Sets.
5. **Inline `new Class().method()` Chains in Java:** Fallback AST resolution requires a typed reference (`StepB nextStep = new StepB(); nextStep.next();`) when JavaParser's symbol solver lacks configured project source roots.
6. **Synchronous Upload Ceiling (`JB-1`):** Synchronous `POST /api/projects` works comfortably up to ~500–1,000 files (`4.16 s` worst-case at 300 files vs. `30 s` timeout). Supporting multi-thousand-file monorepos is straightforward future work via asynchronous worker queues + PostgreSQL persistence.
7. **Post-MVP Stretch Roadmap:** Direct GitHub URL import with strict archive caps, commit-to-commit architectural diffing, TypeScript/Go language extractors, container orchestration (`docker-compose`), and optional LLM explanations strictly grounded in extracted deterministic evidence.

---

## Chapter 7 — Conclusion & References

CodeAtlas delivers a complete, tested, security-hardened, cross-language architecture intelligence platform that bridges Java and Python repositories under one verifiable schema. Every requirement—from OWASP-aligned `.zip` sanitization and zero-execution AST parsing (`ACC-1`, `ACC-2`) to edge-kind granularity (`INT-1`), NetworkX Tarjan SCC cycle detection, Reverse-BFS Potential Impact exploration (`PY-1`), internal token protection (`SEC-1`), automated Playwright browser E2E (`NFR-3`), and reproducible quantitative benchmarking (`NFR-2`)—has been implemented and empirically verified.

### Technical References & Standards Used
1. Tarjan, R. (1972). *Depth-first search and linear graph algorithms.* SIAM Journal on Computing, 1(2), 146–160 (Basis for `networkx.strongly_connected_components`).
2. JSON Schema Draft 2020-12 Specification (`https://json-schema.org/draft/2020-12/schema`) — Contract basis for `shared/graph-schema/graph.v1.schema.json`.
3. JavaParser Documentation (`https://javaparser.org/`) — JVM AST parsing and symbol resolution (`v3.26.2`).
4. Python `ast` Standard Library Documentation (`https://docs.python.org/3/library/ast.html`) & PEP 420 (*Implicit Namespace Packages*).
5. NetworkX Documentation (`https://networkx.org/documentation/stable/`) — Directed graph analytics (`v3.7`).
6. Cytoscape.js Documentation (`https://js.cytoscape.org/`) — Interactive browser graph visualization (`v3.30.2`).
7. OWASP File Upload Cheat Sheet (`https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html`) — Basis for `ZipSecurityValidator`.
8. Spring Boot Reference Documentation (`https://spring.io/projects/spring-boot`) & FastAPI Documentation (`https://fastapi.tiangolo.com/`).
