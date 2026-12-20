# CodeAtlas — Cross-Language Software Architecture Intelligence Platform

CodeAtlas is a full-stack static-analysis and software architecture intelligence platform for **Java** and **Python** repositories. It safely ingests uploaded repository ZIP archives (up to **100 MB**), parses source structures without executing untrusted code, builds a unified cross-language dependency graph, detects circular dependencies, computes coupling metrics, estimates change-impact blast radius, and renders interactive **Architecture Maps** and multi-level **Data Flow Diagrams (DFD)** with downloadable **JSON** and **CSV** reports.

> **Primary Specification:** [`CodeAtlas_Final_Year_Project_Guide (1).pdf`](./CodeAtlas_Final_Year_Project_Guide%20(1).pdf)

---

## Key Features

1. **Hardened Repository ZIP Ingestion (100 MB Ceiling):** Validates ZIP headers, file extensions, archive/extracted sizes (`104,857,600` bytes max client & `100 MB` Spring multipart upload), compression-ratio bomb limits, entry count limits, symlinks, and ZipSlip path-traversal safety before isolated extraction. Uploaded code is never executed.
2. **Cross-Language Static Analysis:**
   - **Java** via **JavaParser** (`package`, files, `class`, `interface`, `enum`, `record`, `@interface`, constructors/methods, `import static`, inheritance, and statically resolvable calls).
   - **Python** via **Python `ast`** (modules, `__init__.py` & PEP 420 namespace packages, files, classes, functions/methods, absolute/relative imports, inheritance, and statically resolvable calls).
3. **Unified Graph & Structural Analytics:** Normalizes entities and typed edges (`imports`, `contains`, `inherits`, `implements`, `calls`, `depends_on`) with file/line evidence, computing **NetworkX** Tarjan Strongly Connected Components (SCC) cycles and per-node coupling (`in_degree`, `out_degree`, `total_degree`).
4. **Change-Impact Analysis:** Runs bounded reverse-dependency BFS (`maxHops` `1–6`) from any selected symbol/file with shortest-path step evidence and explicit static-analysis disclaimers.
5. **Interactive Architecture Map & Data Flow Diagrams:**
   - **Architecture Map:** Five layouts (`Clustered`, `Hierarchical`, `Layered`, `Force-Directed`, `Circular`), package/folder/file grouping with group expand/collapse, cycle highlighting, impact overlays, and relationship inspector.
   - **Data Flow Diagram (DFD):** Dual-mode viewer covering both the **CodeAtlas System Pipeline** and **Analyzed Repository Flows** across **Level 0 (Context)**, **Level 1 (System)**, and **Level 2 (Process Drill-Down)** with `confirmed`, `statically inferred`, and `unresolved` flow indicators plus SVG/JSON export.
6. **Lightweight Vanilla UI + Midnight Aurora Theme & Theme Selector:**
   - [`frontend-vanilla/`](./frontend-vanilla) delivers a zero-dependency **HTML5 + CSS3 + ES6+ JavaScript** frontend with pure SVG visualizations, native Fetch API integration, and real-time XHR upload progress.
   - Ships with the **Midnight Aurora** theme by default (deep navy canvas `#080D1A`, subtle blue/purple aurora radial gradients, dark navy cards, and coordinated `#3B82F6` / `#8B5CF6` / `#22D3EE` / `#EC4899` / `#22C55E` / `#F59E0B` accents).
   - Includes a live **Theme Selector** in **Settings** (`Midnight Aurora`, `Emerald Glow`, `Sunset Ember`, `Purple Neon`, `Ocean Blue`, and a **Custom Background Colour** picker) with instant preview and automatic `localStorage` persistence.
   - The original **React + TypeScript + Cytoscape.js** frontend is preserved untouched in [`frontend/`](./frontend).

---

## System Architecture

```text
Browser UI (frontend-vanilla on :5173 OR legacy frontend on :5173)
   │  REST JSON / Multipart ZIP (<= 100 MB)
   ▼
Java Spring Boot Gateway (java-backend on :8080)
   ├── ZIP Security Validator & Isolated Workspace Staging
   ├── JavaParser Subprocess / AST Extractor
   ├── SQLite Persistence (projects, analysis_runs, nodes, edges, metrics, diagnostics)
   └── Internal HTTP Client (X-Internal-Token) ──▶ Python FastAPI Engine (python-service on :8001)
                                                      ├── Python AST Visitor Parser
                                                      ├── Graph Normalizer & Schema Validator
                                                      └── NetworkX (Tarjan SCC, Coupling, Impact BFS)
```

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Primary Frontend (`frontend-vanilla/`)** | HTML5, CSS3 Custom Properties, Vanilla ES6+ JavaScript, Fetch API, Pure SVG Visualizations |
| **Legacy Frontend (`frontend/`)** | React 18, TypeScript, Vite, Tailwind CSS, Cytoscape.js |
| **Backend Gateway (`java-backend/`)** | Java 25 (Java 23 `-Pjava23` supported), Spring Boot 3.5.16, Maven, JavaParser, SQLite JDBC, JUnit 5 |
| **Analysis Engine (`python-service/`)** | Python 3.11+ (tested on 3.14), FastAPI, Pydantic, Python `ast`, NetworkX, pytest |
| **Contracts & Shared Fixtures (`shared/`)** | JSON Schema Draft 2020-12 (`graph.v1.schema.json`), `unittest` contract tests |

---

## Repository Structure

```text
CodeAtlas/
├── frontend-vanilla/          # Zero-dependency HTML5/CSS3/ES6+ frontend (Midnight Aurora default + Theme Selector)
├── frontend/                  # Original React + TypeScript + Vite + Cytoscape.js frontend (preserved)
├── java-backend/              # Spring Boot gateway API, ZIP security, JavaParser, SQLite persistence
├── python-service/            # FastAPI service, Python AST parser, NetworkX graph & impact analytics
├── shared/
│   └── graph-schema/          # Versioned JSON schema & contract validation fixtures
├── sample-repositories/       # Safe Java, Python, and mixed-polyglot sample fixtures
├── docs/                      # Architecture, evaluation results, security guide, slides & report docs
├── tests/                     # Cross-service E2E (Playwright) & experimental evaluation harness
├── .env.example               # Environment variable template (never commit real .env files)
└── .gitignore                 # Ignore rules for Java, Python, Node/JS, IDEs, Windows, DBs & secrets
```

---

## Setup & Running Locally

### Prerequisites
- **Java JDK 25** (or **JDK 23** with Maven profile `-Pjava23`)
- **Apache Maven 3.9+** (or included wrapper/configuration)
- **Python 3.11+** with virtual environment (`python-service/.venv`)
- **Node.js 20+** (only needed for Vanilla unit tests via `node --test`, E2E tests, or legacy React `frontend/`)

### Environment Configuration
Copy the example templates before running custom environments (do **not** commit `.env` files):
- [`.env.example`](./.env.example)
- [`python-service/.env.example`](./python-service/.env.example)
- [`frontend/.env.example`](./frontend/.env.example)

### Start All Services (3 Separate Terminals)

1. **Terminal 1 — Python FastAPI Service (`http://127.0.0.1:8001`):**
   ```powershell
   cd python-service
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
   ```

2. **Terminal 2 — Java Spring Boot Backend (`http://localhost:8080`):**
   ```powershell
   # Java 25 (default profile)
   $env:JAVA_HOME = "C:\path\to\jdk-25"
   mvn -o -f java-backend\pom.xml spring-boot:run

   # Or Java 23
   # $env:JAVA_HOME = "C:\Program Files\Java\jdk-23"
   # mvn -o -Pjava23 -f java-backend\pom.xml spring-boot:run
   ```

3. **Terminal 3 — Vanilla JS Frontend (`http://127.0.0.1:5173`):**
   ```powershell
   python -m http.server 5173 --bind 127.0.0.1 --directory frontend-vanilla
   ```
   *(Optional legacy React frontend: `cd frontend; npm install; npm run dev -- --host 127.0.0.1 --port 5173`)*

Open **http://127.0.0.1:5173** in your browser. Visit **Settings** to customize between **Midnight Aurora**, **Emerald Glow**, **Sunset Ember**, **Purple Neon**, **Ocean Blue**, or any custom background colour.

---

## Verification & Testing Commands

- **Vanilla Frontend Unit Tests:**
  ```powershell
  node --test frontend-vanilla/tests/vanilla.test.mjs
  ```
- **Python Analysis Engine (`pytest`):**
  ```powershell
  .\python-service\.venv\Scripts\python.exe -m pytest python-service/tests -v
  ```
- **Java Backend (`mvn test` on Java 25 / Java 23):**
  ```powershell
  mvn -o -f java-backend\pom.xml clean test
  ```
- **Shared Graph Schema Contract Tests:**
  ```powershell
  .\python-service\.venv\Scripts\python.exe -m unittest discover -s shared/graph-schema/tests -v
  ```

---

## Key Documentation

- [System Architecture](./SYSTEM_ARCHITECTURE.md)
- [API Documentation](./API_DOCUMENTATION.md)
- [Database Design](./DATABASE_DESIGN.md)
- [Security & ZIP Validation Guide](./docs/security-and-validation.md)
- [Final Testing Report](./docs/final-testing-report.md)
- [Experimental Evaluation Results](./docs/evaluation-results.md)
- [Production & Deployment Guide](./docs/deployment.md)
