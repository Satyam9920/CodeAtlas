# CodeAtlas — User & Operations Manual

> **Version:** `0.1.0` (`Schema v1.0.0`)  
> **Workspace Root:** `C:\Users\satya\OneDrive\Desktop\CodeAtlas`

CodeAtlas is a local static-analysis and software architecture intelligence platform for **Java** and **Python** source-code repositories. It accepts `.zip` repository archives, extracts structure safely without executing uploaded code, computes dependency cycles and coupling metrics, traces potential change-impact ripple effects, and exports portable **JSON** and **CSV** reports.

---

## 1. Prerequisites & Environment Verification

Verify the following runtimes on your machine before starting CodeAtlas:

| Component | Required Minimum | Project-Verified Runtime |
| :--- | :--- | :--- |
| **Java JDK** | JDK `17+` | Oracle JDK `23` (`C:\Program Files\Java\jdk-23`) |
| **Apache Maven** | `3.9+` | Bundled portable Maven `3.9.9` (`.tools\apache-maven-3.9.9`) |
| **Python** | `3.11+` | Python `3.14.10` in isolated venv (`python-service\.venv`) |
| **Node.js & npm** | Node `20+` | Bundled portable Node `v24.11.1` (`.tools\node-v24.11.1-win-x64`) |
| **Browser** | Modern Chromium/Chrome/Edge | Google Chrome or Microsoft Edge |

### Optional Initial Configuration
Copy environment templates if you want custom ports, limits, or internal security tokens:
- Root reference: [`.env.example`](../.env.example)
- Frontend: [`frontend/.env.example`](../frontend/.env.example)
- Python engine: [`python-service/.env.example`](../python-service/.env.example)

> **Security note:** Never commit `.env` files or SQLite database files. Defaults keep FastAPI bound to `127.0.0.1:8001` with `ALLOW_WORKSPACE_PATH=false`.

---

## 2. Starting CodeAtlas Locally

### Option A — Standard Development Mode (3 Terminals)
Run each command from `C:\Users\satya\OneDrive\Desktop\CodeAtlas`:

1. **Terminal 1 — Python FastAPI Analysis Engine (`http://127.0.0.1:8001`):**
   ```powershell
   cd python-service
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
   ```
2. **Terminal 2 — Spring Boot Backend Gateway (`http://localhost:8080`):**
   ```powershell
   $env:JAVA_HOME = "C:\Program Files\Java\jdk-23"
   cd java-backend
   ..\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -f pom.xml spring-boot:run
   ```
3. **Terminal 3 — React + Vite UI (`http://127.0.0.1:5173`):**
   ```powershell
   $env:Path = "$PWD\.tools\node-v24.11.1-win-x64;" + $env:Path
   cd frontend
   npm run dev -- --host 127.0.0.1 --port 5173
   ```
Open **`http://127.0.0.1:5173`** in your browser.

### Option B — Hardened Production Preview Mode
See [`docs/deployment.md`](./deployment.md) for full proxy instructions. Locally:
1. Build frontend assets (`npm run build` in `frontend/`).
2. Start FastAPI with `ENABLE_API_DOCS=false`, `ALLOW_WORKSPACE_PATH=false`, and `INTERNAL_API_TOKEN=<shared-secret>`.
3. Start Spring Boot with `SPRING_PROFILES_ACTIVE=prod` and matching `INTERNAL_API_TOKEN=<shared-secret>`.
4. Serve the built bundle via `npm run preview -- --host 127.0.0.1 --port 4173` and open **`http://127.0.0.1:4173`**.

---

## 3. Walkthrough of All Eight Dashboard Pages

Ready-to-upload sample repository archives are available in [`sample-repositories/zips/`](../sample-repositories/zips/):
- `java-sample-mini.zip` (Java packages, interface, inheritance, `BillingService <-> OrderService` cycle)
- `python-sample-mini.zip` (Python package, relative imports, `auth.py <-> audit.py` cycle)
- `mixed-polyglot-mini.zip` (Java gateway + Python worker with one cycle per language)

### 3.1 Overview (`/`)
Shows workspace repository counts, Java vs. Python source distribution, active entity/edge/cycle KPIs, latest run telemetry, and a quick-access recent projects directory.

![Overview Dashboard](./screenshots/01-overview.png)

### 3.2 Projects (`/projects`)
1. Drag and drop a `.zip` file onto **Repository ZIP dropzone** (or click **Choose ZIP File**).
2. Optionally enter a custom **Project Name**.
3. Click **Upload & Analyze** (client validation checks `.zip`, non-empty, $\le 100\text{ MB}$; server enforces `ZipSecurityValidator` limits).
4. Inspect **Selected Project Details** (Nodes, Edges, Cycles, Diagnostics) and **Analysis Run History**, click **Open** to launch Architecture Map, or click the trash button to permanently remove a project via the confirmation modal.

![Projects Management and ZIP Upload](./screenshots/02-projects-upload.png)

### 3.3 Architecture Map (`/architecture`)
- Interactive **Cytoscape.js** canvas supporting `Force (COSE)`, `Hierarchy`, `Grid`, and `Circle` layouts alongside zoom/fit/re-layout controls.
- Filter by **Language** (`All`, `Java Only`, `Python Only`), **Granularity** (`File`, `Symbol`, `All`), **Search**, **Edges** (`depends_on`, `imports`, `inherits`, `implements`, `calls`, `contains`), and **Nodes**.
- Click any node on the canvas (or in the **Detected Cycles** strip below the graph) to inspect source file coordinates, coupling degrees, incoming/outgoing edges, **Focus Neighborhood** (`Depth 0..3`), or jump to **Trace Change Impact**.

![Architecture Map and Node Inspector](./screenshots/03-architecture-map-inspector.png)

### 3.4 Dependency Analysis (`/dependencies`)
Lists strongly connected circular dependency chains detected via Tarjan SCC, with **Open in Map** cycle highlighting and a searchable, sortable edge evidence table showing exact file paths, line numbers, and fan-in / fan-out counts. Switch **Edge kind filter** between `depends_on`, `imports`, `inherits`, `implements`, and `calls` to inspect both file-level and symbol-level dependencies.

![Dependency Analysis and Tarjan SCC Cycles](./screenshots/04-dependency-cycles.png)

### 3.5 Code Metrics (`/metrics`)
Computes repository node/edge composition bars and sortable node coupling tables (`in_degree`, `out_degree`, `total_degree`, `Cycle Members Only`). Changing **Edge Basis** dynamically adapts node granularity (`File nodes` for `depends_on`, `Function & Method nodes` for `calls`, `Class & Interface nodes` for `inherits`/`implements`).

![Code Metrics with Calls Edge Basis](./screenshots/05-code-metrics-calls.png)

### 3.6 Change Impact (`/impact`)
Select a **Target Node** (via dropdown or **Target Explorer**), choose **Max Hops (`1..6`)**, and select relationship kinds to trace reverse dependencies.
- Every result carries the **Potential Impact Set** warning banner reminding evaluators that static traversal cannot observe dynamic dispatch, reflection, or cross-process runtime bindings.
- Filter impacted nodes by **All / Direct (Hop 1) / Indirect (Hop 2+)** tiers, expand **Dependency Path Evidence** rows to verify exact line-level dependency chains, or click **Highlight in Architecture Map**.

![Change Impact Analysis and Evidence Paths](./screenshots/06-change-impact.png)

### 3.7 Reports (`/reports`)
Select any project and analysis run to preview **Summary** (top coupled nodes), **Nodes & Edges**, or **Raw JSON** (with copy-to-clipboard). Click **Export JSON** or **Export CSV** to download portable reports directly to your machine.

![Reports Preview and JSON/CSV Export](./screenshots/07-reports-export.png)

### 3.8 Settings (`/settings`)
Displays the active frontend `VITE_API_BASE_URL`, request/upload timeouts, live readiness checks from Spring Boot `GET /health` (`Spring Boot Gateway`, `SQLite Persistence`, `Python FastAPI Engine`), and CodeAtlas Design Identity color swatches.

![Settings and Backend Telemetry](./screenshots/08-settings-health.png)

---

## 4. Troubleshooting Common Issues

| Symptom / Error | Cause | Resolution |
| :--- | :--- | :--- |
| **`API OFFLINE` / `BACKEND_UNREACHABLE`** | Spring Boot (`:8080`) or FastAPI (`:8001`) is not running or `VITE_API_BASE_URL` mismatches. | Check Terminal 1 & 2 logs and probe `http://localhost:8080/health` (`status: "UP"`). |
| **`400 ZIP_SLIP_DETECTED` or `INVALID_ZIP`** | Archive contains `../` path entries, symlinks, disguised non-ZIP file, or zero `.java`/`.py` files. | Recreate archive cleanly from a standard directory without parent-traversal entries. |
| **`413 PAYLOAD_TOO_LARGE` / `TOO_MANY_ZIP_ENTRIES`** | Archive exceeds `100 MB` compressed, `250 MB` uncompressed sources, `100:1` ratio, or `5,000` entries. | Remove build/vendor folders (`target/`, `node_modules/`, `.venv/`) before zipping, or adjust limits in `.env`. |
| **`502 BAD_GATEWAY` / `504 GATEWAY_TIMEOUT`** | FastAPI service stopped, token mismatch (`INTERNAL_API_TOKEN`), or repo exceeds `30 s` timeout. | Ensure `INTERNAL_API_TOKEN` matches across Spring Boot and FastAPI and confirm `http://127.0.0.1:8001/health` returns `UP`. |
| **Missing `npm` / `mvn` command in PowerShell** | Project uses portable `.tools/` binaries instead of global PATH. | Prepend `.tools\node-v24.11.1-win-x64` to `$env:Path` and set `$env:JAVA_HOME` before running Maven. |
