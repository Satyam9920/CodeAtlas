# CodeAtlas — Project Specification

> **Project Name:** CodeAtlas — A Cross-Language Software Architecture Intelligence Platform  
> **Primary Specification Source:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Sections 1–21)  
> **Project Location:** `C:\Users\satya\OneDrive\Desktop\CodeAtlas`  
> **Project Type:** Final-Year B.Tech Computer Science Major Project (4-Member Team)

---

## 1. Executive Summary

CodeAtlas is a deterministic static-analysis and interactive software architecture visualization platform for **Java** and **Python** source-code repositories. Given an uploaded repository ZIP archive, CodeAtlas validates and extracts the archive safely, parses supported Java and Python files into a unified node-and-edge dependency graph, runs graph algorithms to detect circular dependencies and calculate coupling/structural metrics, estimates potential change impact via reverse graph traversal, and lets users explore and export findings through a web dashboard.

CodeAtlas is **not** a compiler, code generator, or AI-driven black box. Its core value rests on reproducible static parsing (JavaParser and Python `ast`), graph theory (NetworkX), strict traceability (`file_path`, `start_line`, `end_line`, `evidence_file`, `evidence_line`), and honest reporting of static-analysis boundaries.

### One-Line Pitch
> *"CodeAtlas helps developers understand an unfamiliar Java or Python codebase by visualizing dependencies, detecting structural risks and estimating change impact before code is modified."*

---

## 2. Problem Statement & Motivation

Developers onboarding onto unfamiliar codebases spend significant effort locating modules, tracing cross-file dependencies, and estimating the blast radius of proposed edits. Existing IDEs and language-specific linters rarely offer a compact, cross-language architectural map that connects structural metrics, dependency cycles, and traceable change-impact paths in one interactive view.

**Problem Statement:**  
Design and implement a platform that extracts selected structural relationships from Java and Python repositories, normalizes them into a shared graph representation, computes architecture metrics and circular dependencies, visualizes the dependency graph interactively, and provides a traceable estimate of potential change impact.

### Intended Users
1. **Students** studying unfamiliar repositories or preparing software engineering projects.
2. **Developers** reviewing module boundaries and architecture before modifying code.
3. **Project Maintainers** needing a quick overview of dependency hotspots and cycles.
4. **Teaching Staff** demonstrating modularity, coupling, and dependency design principles.

---

## 3. Scope: MVP vs. Stretch Goals

### 3.1 Minimum Viable Product (MVP)

| Feature | Definition & Requirements |
| :--- | :--- |
| **ZIP Repository Upload** | Upload a `.zip` project archive via web UI or REST API; enforce file size, uncompressed size (zip-bomb), file count, extension allowlist, and path-traversal checks; extract into an isolated server-side temporary workspace. |
| **Java Source Analysis** | Use **JavaParser** to extract packages, files, classes, interfaces, methods, imports, containment, inheritance (`extends`/`implements`), and statically resolvable call relationships with line ranges. |
| **Python Source Analysis** | Use **Python `ast`** to extract modules, files, classes, functions/methods, imports, containment, inheritance where resolvable, and statically resolvable call relationships with line ranges. |
| **Shared Dependency Graph** | Normalize Java and Python parser outputs into a single versioned JSON graph schema preserving language, file path, line numbers, edge type, evidence file/line, and confidence level. |
| **Architecture Dashboard** | Interactive **React + TypeScript + Cytoscape.js** interface supporting search, filtering (by language, node kind, edge kind, granularity), node detail inspection, and neighborhood expansion. |
| **Structural Analysis** | Detect circular dependencies via Strongly Connected Components (SCC) on chosen dependency edges (returning cycle members and concrete cycle paths); compute in-degree, out-degree, cycle membership, and summary counts. |
| **Change-Impact Analysis** | Given a target node, traverse the reverse dependency graph up to $N$ hops to produce a **potential impact set**, reporting hop distance, relationship types, and evidence paths. |
| **Report Export** | Export architecture summary, structural metrics, cycles, and findings as **JSON** and **CSV** (PDF optional). |

### 3.2 Stretch Goals (Strictly Post-MVP)

| Stretch Feature | Condition to Attempt |
| :--- | :--- |
| **GitHub Repository Import** | Public repository URL import with strict size limits, rate-limit handling, and zero plaintext tokens. |
| **Commit Comparison** | Safe snapshot/checkout comparison of two revisions showing added/removed nodes/edges and metric deltas. |
| **Opt-in AI Explanations** | Plain-language summaries grounded strictly in extracted deterministic evidence; explicit user opt-in and privacy notice; no paid AI API requirement. |
| **Additional Languages** | JavaScript/TypeScript or C/C++ parsers only after Java and Python pipelines are validated. |

### 3.3 Explicit Non-Goals for Release 1
- Proving runtime program correctness or guaranteeing that every impacted component will fail.
- Full compiler-grade semantic resolution (e.g., complex generics inference, reflection, dynamic dispatch, monkey-patching, bytecode/annotation-generated code).
- Automatic code rewriting or autonomous refactoring.
- Compiling, executing, or running build scripts (`pom.xml`, `setup.py`, etc.) from uploaded repositories — **uploaded code is treated strictly as untrusted static data**.
- Blockchain, IoT, or custom-trained LLMs.

---

## 4. Functional Requirements

### 4.1 End-to-End User Workflow
1. **Select & Upload:** User uploads a `.zip` archive containing Java and/or Python source files (and optional project name).
2. **Validate:** Backend checks ZIP magic bytes, archive size, uncompressed size ratio, entry count, path traversal (`../`, symlinks), and filters supported extensions (`.java`, `.py`).
3. **Discover:** System catalogs supported files, computes language distribution, and assigns a unique `project_id` and `run_id`.
4. **Parse:** Spring Boot invokes the JavaParser extractor on `.java` files and sends `.py` file manifests/workspace references (or file payloads) to the FastAPI Python AST extractor.
5. **Normalize:** Both parser outputs conform to the shared JSON schema (`shared/graph-schema/`). The graph engine merges and deduplicates nodes/edges and generates normalized `depends_on` edges alongside typed edges (`imports`, `contains`, `inherits`, `implements`, `calls`).
6. **Analyze:** NetworkX computes SCC cycles, per-node coupling metrics (in-degree, out-degree, cycle membership), repository summary metrics, and prepares reverse-adjacency indices for change-impact queries.
7. **Explore:** User inspects the interactive Cytoscape.js graph, toggles file-level vs. symbol-level granularity, searches/filters nodes and edges, highlights cycles, and runs change-impact queries.
8. **Export:** User downloads structured JSON or CSV reports containing graph summary, cycle reports, node metrics, and impact findings.

### 4.2 Supported Language Constructs (MVP Contract)

#### Java (via JavaParser)
- **Entities:** `package`, `file`, `class` (including `enum` & `record` declarations), `interface` (including `@interface` annotations), `method`.
- **Relationships:**
  - `contains`: package $\to$ file/type, file $\to$ top-level type, class/interface $\to$ method.
  - `imports`: file/type $\to$ imported package or type (including `import static`; internal repo targets resolved, external targets tagged via diagnostics).
  - `inherits` / `implements`: class/interface $\to$ extended type, class/`enum`/`record` $\to$ implemented interface(s).
  - `calls`: statically resolvable intra-repo method/constructor calls (including static imports; unresolved dynamic dispatch and reflection documented honestly).
  - `depends_on`: derived file-level architectural dependency edges aggregating `imports`, `inherits`, `implements`, and `calls` without overwriting underlying typed edges.

#### Python (via Python `ast`)
- **Entities:** `module`/`package` (including PEP 420 namespace packages and `src/` layouts without `__init__.py`), `file`, `class`, `function`/`method`.
- **Relationships:**
  - `contains`: package $\to$ module/file, file $\to$ class/top-level function, class $\to$ method.
  - `imports`: `import x`, `from x import y`, and relative imports (`from . import y`, `from ..pkg import z`) resolved against repository roots.
  - `inherits`: class base classes (`class Foo(Bar):`) resolved when matching parsed intra-repo classes.
  - `calls`: statically resolvable function/method calls (`foo()`, `self.bar()`, `imported_mod.fn()`) within repo scope.
  - `depends_on`: derived module/file-level and class-level architectural dependency edges.

---

## 5. Non-Functional Requirements & Acceptance Targets

From Section 3 and Section 14 of `CodeAtlas_Final_Year_Project_Guide (1).pdf` (targets to be experimentally validated, not assumed):

| Area | Proposed Acceptance Target |
| :--- | :--- |
| **Supported Input** | Accept valid `.zip` files with `.java` and/or `.py` files; reject unsafe, empty, or unsupported archives with clear HTTP `4xx` errors and zero stack-trace leaks. |
| **Extraction Accuracy** | $\ge 90\%$ precision on manually labeled import/dependency relationships in the evaluation sample repositories. |
| **Graph Analysis** | SCC cycle detection and in-degree/out-degree/coupling metrics return 100% reproducible, deterministic results on controlled test graphs. |
| **Change Impact** | Measure and report precision, recall, and F1 against a manually labeled change-impact baseline; explicitly label output as *"potential impact set"*. |
| **Usability** | A user can upload a sample ZIP, inspect the graph, filter nodes/edges, trace a cycle or impact path, and export a JSON/CSV report without developer intervention. |
| **Performance** | Benchmark analysis runtime, peak memory, graph size (nodes/edges), and failure rate across small, medium, and larger repositories in a documented fixed test environment. |
| **Security & Privacy** | Never execute uploaded code; protect against Zip Slip, zip bombs, oversized files, and path disclosure; auto-clean temporary extracted workspaces after analysis. |

---

## 6. Known Limitations (To Document & Surface in UI)

Static analysis cannot reliably resolve all runtime behaviors. CodeAtlas must explicitly surface these boundaries in documentation and UI tooltips:
1. Reflection (`Class.forName`, `getattr`, `importlib.import_module`).
2. Dynamic dispatch / polymorphism across unresolvable interfaces or duck-typed Python variables.
3. Monkey-patching, decorators altering signatures at runtime, or metaprogramming.
4. Generated code not present in source (e.g., Lombok bytecode generation, build-time codegen).
5. External third-party library internals (outside the uploaded repository).
