# CodeAtlas — Cross-Language Software Architecture Intelligence Platform

![Java](https://img.shields.io/badge/Java-25%20%7C%2023-007396?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.5.16-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=flat-square&logo=fastapi&logoColor=white)
![Frontend](https://img.shields.io/badge/Frontend-Vanilla%20ES6%2B%20%7C%20React%2018-3B82F6?style=flat-square)
![Database](https://img.shields.io/badge/Database-SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)

**Repository:** [https://github.com/Satyam9920/CodeAtlas](https://github.com/Satyam9920/CodeAtlas)  
**Primary Specification:** [`CodeAtlas_Final_Year_Project_Guide.pdf`](./CodeAtlas_Final_Year_Project_Guide.pdf)

**CodeAtlas** is a static-analysis and software architecture intelligence platform designed to help developers and engineering students understand unfamiliar **Java** and **Python** codebases without executing untrusted source code. It ingests repository ZIP archives up to **100 MB**, extracts structural entities and typed relationships into a versioned shared graph schema, detects circular dependencies via strongly connected components, computes structural coupling metrics, estimates change-impact blast radius, and renders interactive **Architecture Maps** and multi-level **Data Flow Diagrams (DFDs)** with **JSON** and **CSV** report exports.

---

## Table of Contents

- [Key Features](#key-features)
- [System Architecture Overview](#system-architecture-overview)
- [Screenshots](#screenshots)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup & Configuration](#setup--configuration)
- [Running the Services](#running-the-services)
  - [Frontend Option A — Lightweight Vanilla JS (Recommended)](#frontend-option-a--lightweight-vanilla-js-recommended)
  - [Frontend Option B — Original React + TypeScript Frontend](#frontend-option-b--original-react--typescript-frontend)
- [Testing & Verification](#testing--verification)
- [Documentation Index](#documentation-index)
- [Contributing](#contributing)

---

## Key Features

- **Hardened ZIP Repository Ingestion (100 MB Limit):** Enforces `.zip` extension and header checks, a **100 MB (`104,857,600` bytes)** client/server upload ceiling, **250 MB** uncompressed extraction cap, **100:1** compression-ratio bomb protection, **5,000** entry cap, symlink rejection, and ZipSlip path-traversal prevention. Uploaded repositories are strictly parsed as text and **never executed**.
- **Cross-Language Static Extraction:**
  - **Java (`JavaParser` + repo-scoped symbol solver):** Extracts packages, source files, classes, interfaces, enums, records, annotation types, constructors/methods, static imports, inheritance (`inherits`/`implements`), and intra-repo calls.
  - **Python (`ast` module):** Extracts regular (`__init__.py`) and PEP 420 namespace packages, modules, classes, functions/methods, absolute/relative imports, class inheritance, and statically resolvable calls.
- **Circular Dependency Detection & Coupling Metrics (`NetworkX`):** Computes Tarjan **Strongly Connected Components (SCC)** to isolate cyclic file/module chains alongside per-node `in_degree`, `out_degree`, `total_degree`, and cycle membership scoped per relationship basis (`depends_on`, `imports`, `inherits`, `implements`, `calls`).
- **Traceable Change-Impact Analysis:** Traverses reverse dependency edges up to configurable hop depth (`1–6`, controlled by `MAX_IMPACT_HOPS`) from any selected symbol or file, classifying direct (hop `1`) and indirect (hop `2+`) candidates with step-by-step path evidence and explicit static-estimation disclaimers.
- **Interactive Visualizations:**
  - **Architecture Map:** Multi-layout dependency explorer (`Clustered`, `Hierarchical`, `Layered`, `Force-Directed`, `Circular`), package/folder/file grouping with expand/collapse, cycle overlays, impact overlays, and relationship inspector.
  - **Data Flow Diagram (DFD):** Multi-level (`Level 0` Context, `Level 1` System, `Level 2` Drill-Down) explorer for both the **CodeAtlas System Pipeline** and **Analyzed Repositories**, distinguishing confirmed, statically inferred, and unresolved flows with SVG/JSON exports.
- **Portable Reports & Persistence:** Persists projects, analysis runs, nodes, edges, metrics, and diagnostics in **SQLite**, supporting **JSON** and **CSV** downloads.
- **Midnight Aurora UI & Live Theme Customizer (`frontend-vanilla/`):**
  - Ships by default with the **Midnight Aurora** theme (deep navy `#080D1A` with blue/purple aurora radial gradients and coordinated `#3B82F6` / `#8B5CF6` / `#22D3EE` / `#EC4899` / `#22C55E` / `#F59E0B` accents).
  - Includes an interactive **Settings → Theme Selector** supporting **Midnight Aurora**, **Emerald Glow**, **Sunset Ember**, **Purple Neon**, **Ocean Blue**, and a **Custom Background Colour** picker with live preview and `localStorage` persistence.

---

## System Architecture Overview

CodeAtlas separates API orchestration, language parsing, graph analytics, and UI rendering across four decoupled modules connected by a strict JSON contract:

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  Frontend Layer (Choose One on Port 5173)                                  │
│  • frontend-vanilla/ : HTML5, CSS3, ES6+ JS, Fetch API, Pure SVG Canvases  │
│  • frontend/         : React 18, TypeScript, Vite, Tailwind, Cytoscape.js  │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ HTTP / REST + Multipart ZIP (<= 100 MB)
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  Java Spring Boot Gateway (java-backend/ on Port 8080)                     │
│  • ZipSecurityValidator & WorkspaceManager (isolated staging & guards)     │
│  • JavaSourceParser (JavaParser AST & symbol resolution)                   │
│  • GraphPersistenceService & SQLite JDBC (projects, runs, nodes, edges)    │
│  • GraphSchemaValidator & Report CSV/JSON Serialization                    │
└────────────────────────────────────┬───────────────────────────────────────┘
                                     │ Internal JSON RPC (X-Internal-Token)
                                     ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  Python FastAPI Analysis Engine (python-service/ on Port 8001)             │
│  • PythonASTParser (ast visitor + PEP 420 package indexing)                │
│  • GraphNormalizer (schema v1 conformance against shared/graph-schema/)    │
│  • NetworkX Graph Engine (Tarjan SCC cycles, coupling, reverse-BFS impact) │
└────────────────────────────────────────────────────────────────────────────┘
```

- **`frontend-vanilla/` (Primary Lightweight UI):** Zero-build, dependency-free HTML5/CSS3/ES6+ web application designed for minimal RAM overhead (`python -m http.server`) with custom SVG Architecture & DFD renderers, Midnight Aurora theming, and full backend parity.
- **`frontend/` (Preserved React UI):** Full React 18 + TypeScript + Vite single-page application powered by Cytoscape.js graph layouts and Axios API clients.
- **`java-backend/`:** Spring Boot `3.5.16` application serving public REST APIs (`/health`, `/api/projects/**`), enforcing ZIP archive safety, parsing Java sources via JavaParser, persisting snapshots in SQLite, and invoking the internal Python service.
- **`python-service/`:** Loopback-bound FastAPI service running Python AST parsing, cross-language graph merging/normalization, Tarjan cycle detection, coupling scoring, and change-impact BFS traversal.
- **`shared/graph-schema/`:** Language-agnostic Draft 2020-12 JSON Schema (`graph.v1.schema.json`), shared validator (`validator.py`), and sample expected fixtures validated by both services.

---

## Screenshots

All screenshots below are captured directly from live CodeAtlas runs and stored in the repository:

### Data Flow Diagram (Analyzed Repository Flows)
![CodeAtlas Data Flow Diagram Snapshot](./CodeAtlas_Running_Snapshot.png)

### Workspace & Architecture Views (`docs/screenshots/`)

| View | Screenshot | Highlights Shown |
|---|---|---|
| **Overview Dashboard** | ![Overview Dashboard](./docs/screenshots/01-overview.png) | Active repository KPIs, Java/Python language distribution, run telemetry, and recent repositories. |
| **Projects & ZIP Upload** | ![Projects Upload](./docs/screenshots/02-projects-upload.png) | Repository directory, drag-and-drop ZIP uploader (100 MB ceiling), run history, and diagnostics. |
| **Architecture Map & Inspector** | ![Architecture Map Inspector](./docs/screenshots/03-architecture-map-inspector.png) | Interactive dependency map for `mixed-polyglot-mini` with cycle highlighting and Node Inspector panel. |
| **Dependency Analysis & Cycles** | ![Dependency Cycles](./docs/screenshots/04-dependency-cycles.png) | Tarjan Strongly Connected Components (`scc_1`, `scc_2`), normalized `depends_on` edges, and evidence paths. |
| **Code Metrics** | ![Code Metrics](./docs/screenshots/05-code-metrics-calls.png) | Edge-basis metrics (`calls`), node-kind/language distributions, and coupling scores. |
| **Change Impact Analysis** | ![Change Impact](./docs/screenshots/06-change-impact.png) | Static reverse-dependency traversal from `Identifiable.java` showing direct (`1`) and indirect (`3`) impact tiers. |
| **Reports & Exports** | ![Reports Export](./docs/screenshots/07-reports-export.png) | Persisted run report summary, top coupled nodes, and CSV / JSON download controls. |
| **Settings & Gateway Health** | ![Settings Health](./docs/screenshots/08-settings-health.png) | Live Spring Boot, SQLite, and FastAPI `/health` telemetry alongside configuration limits. |

---

## Technology Stack

| Layer | Technologies Used |
|---|---|
| **Frontend — Lightweight (Default)** | HTML5, CSS3 Custom Properties, Vanilla JavaScript (ES6+ Modules), Fetch API (+ XHR for upload progress), Inline Interactive SVG |
| **Frontend — React (Preserved)** | React `18.3`, TypeScript `5.7`, Vite `6`, Tailwind CSS `3.4`, Cytoscape.js `3.30`, React Router `6`, Axios |
| **Java Backend & Parser** | Java `25` (Java `23` supported via `-Pjava23`), Spring Boot `3.5.16`, Maven, JavaParser `3.26.2`, Apache Commons Compress `1.27.1`, Networknt JSON Schema Validator `1.5.4` |
| **Python Analysis Engine** | Python `3.11+` (`ast` stdlib), FastAPI, Uvicorn, Pydantic v2, NetworkX `3.4+`, `jsonschema` |
| **Database & Schema Contract** | SQLite (`sqlite-jdbc` `3.47.1`), JSON Schema Draft 2020-12 (`shared/graph-schema/graph.v1.schema.json`) |
| **Testing & Evaluation** | JUnit 5 (Maven), `pytest`, Node.js built-in test runner (`node --test`), Vitest, Playwright, Python `unittest` |

---

## Project Structure

```text
CodeAtlas/
├── frontend-vanilla/          # Zero-dependency HTML5/CSS3/ES6+ frontend (Midnight Aurora theme + Theme Selector)
├── frontend/                  # Original React + TypeScript + Vite + Cytoscape.js frontend (preserved)
├── java-backend/              # Spring Boot API gateway, ZIP security, JavaParser, SQLite persistence
├── python-service/            # FastAPI service, Python AST parser, NetworkX cycle/metrics/impact engine
├── shared/
│   └── graph-schema/          # Versioned graph.v1.schema.json, validator.py, and schema fixture tests
├── sample-repositories/       # Safe Java, Python, and mixed-polyglot sample projects & ZIP archives
├── docs/                      # Architecture docs, user manual, security guide, evaluation reports & screenshots
├── tests/                     # Cross-service Playwright E2E suite & experimental evaluation harness
├── .env.example               # Root environment variable template (never commit real .env files)
├── .gitignore                 # Exclusions for Java, Python, Node/JS, IDEs, Windows, DBs & secrets
└── README.md                  # Repository documentation
```

---

## Prerequisites

- **Java JDK 25** (or **JDK 23** when using Maven profile `-Pjava23`)
- **Apache Maven 3.9+** (`mvn` on PATH or bundled locally)
- **Python 3.11+** (tested with Python 3.14; virtual environment recommended under `python-service/.venv`)
- **Node.js 20+** *(only required to run `frontend-vanilla` Node unit tests, Playwright E2E tests, or the preserved React `frontend/`)*

---

## Setup & Configuration

1. **Clone the repository:**
   ```powershell
   git clone https://github.com/Satyam9920/CodeAtlas.git
   cd CodeAtlas
   ```

2. **Create environment files from templates (optional for custom ports/tokens):**
   Copy [`.env.example`](./.env.example), [`python-service/.env.example`](./python-service/.env.example), and [`frontend/.env.example`](./frontend/.env.example) to `.env` before customizing values. Never commit `.env` files, API keys, or SQLite `.db` files.

3. **Create and populate the Python virtual environment:**
   ```powershell
   cd python-service
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   cd ..
   ```

---

## Running the Services

CodeAtlas runs as **three local processes**. Start Backend Services 1 and 2 first, then choose **either** Frontend Option A (`frontend-vanilla/`) or Frontend Option B (`frontend/`), since both bind to `http://127.0.0.1:5173`.

### 1. Start Python FastAPI Analysis Engine (`http://127.0.0.1:8001`)

```powershell
cd python-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

### 2. Start Java Spring Boot Gateway (`http://localhost:8080`)

```powershell
# Default profile: Java 25
$env:JAVA_HOME = "C:\path\to\jdk-25"
mvn -f java-backend\pom.xml spring-boot:run

# Optional Java 23 compatibility profile:
# $env:JAVA_HOME = "C:\Program Files\Java\jdk-23"
# mvn -Pjava23 -f java-backend\pom.xml spring-boot:run
```

### 3. Start One Frontend (`http://127.0.0.1:5173`)

#### Frontend Option A — Lightweight Vanilla JS (Recommended)
Requires zero npm installs or bundlers and runs directly via Python's built-in static server:

```powershell
python -m http.server 5173 --bind 127.0.0.1 --directory frontend-vanilla
```

#### Frontend Option B — Original React + TypeScript Frontend
Use this only if you specifically want the preserved Vite/React + Cytoscape.js interface (do not run simultaneously with Option A on port `5173`):

```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Open **`http://127.0.0.1:5173`** in your browser once all three terminals report ready.

---

## Testing & Verification

Run each layer's automated test suite independently from the repository root:

- **Vanilla Frontend Unit Tests (9 tests covering 100 MB upload validation, API error mapping, layouts, DFDs, and Midnight Aurora theme state):**
  ```powershell
  node --test frontend-vanilla/tests/vanilla.test.mjs
  ```

- **Shared Graph Schema Contract Tests (`unittest`):**
  ```powershell
  .\python-service\.venv\Scripts\python.exe -m unittest discover -s shared/graph-schema/tests -v
  ```

- **Python AST Parser, Graph Engine & FastAPI Tests (`pytest`):**
  ```powershell
  .\python-service\.venv\Scripts\python.exe -m pytest python-service/tests -v
  ```

- **Java Backend & Integration Tests (Java 25 default / Java 23 via `-Pjava23`):**
  ```powershell
  # Java 25 (default)
  mvn -f java-backend\pom.xml clean test

  # Java 23
  mvn -Pjava23 -f java-backend\pom.xml clean test
  ```

- **Legacy React Frontend Typecheck, Unit Tests & Production Build:**
  ```powershell
  cd frontend
  npm install
  npm run typecheck
  npm test
  npm run build
  ```

- **Playwright End-to-End & Evaluation Harness:**
  ```powershell
  # End-to-end suite (requires Chrome/Edge & tests/e2e npm install)
  npm --prefix tests/e2e run test:e2e

  # Reproducible evaluation benchmark & Markdown/SVG report generation
  .\python-service\.venv\Scripts\python.exe .\tests\evaluation\run_evaluation.py --seed 2026
  .\python-service\.venv\Scripts\python.exe .\tests\evaluation\generate_report.py
  ```

---

## Documentation Index

| Document | Description |
|---|---|
| [System Architecture](./SYSTEM_ARCHITECTURE.md) | End-to-end system workflow, service boundaries, and security controls |
| [API Documentation](./API_DOCUMENTATION.md) | Public Spring Boot REST API and internal FastAPI schemas |
| [Database Design](./DATABASE_DESIGN.md) | SQLite schema (`projects`, `analysis_runs`, `nodes`, `edges`, `metrics`) |
| [Security & ZIP Validation Guide](./docs/security-and-validation.md) | Upload size ceilings, ZipSlip prevention, bomb limits, and hardening flags |
| [User Manual](./docs/user-manual.md) | Step-by-step usage walkthrough for analysis and report exports |
| [Final Testing Report](./docs/final-testing-report.md) | Cross-layer automated verification results |
| [Experimental Evaluation Results](./docs/evaluation-results.md) | Extraction precision/recall/F1, SCC cycles, impact, and scalability metrics |
| [Production & Deployment Guide](./docs/deployment.md) | Hardened Spring `prod` profile and FastAPI deployment settings |
| [Frontend Vanilla README](./frontend-vanilla/README.md) | Module layout and run instructions for the Vanilla ES6+ UI |

---

## Contributing

1. Fork or branch from `main` using descriptive feature branch names (e.g., `feature/python-parser-improvement`).
2. Keep frontend, backend, and schema contracts aligned—any change to graph JSON structures must update [`shared/graph-schema/graph.v1.schema.json`](./shared/graph-schema/graph.v1.schema.json) and pass schema contract tests.
3. Never commit `.env` files, personal paths, API tokens, virtual environments (`.venv/`), `node_modules/`, build folders (`target/`, `dist/`), or local SQLite databases (`java-backend/data/`).
4. Run the relevant unit and integration tests for any modified module before opening a pull request.
