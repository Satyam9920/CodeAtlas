# CodeAtlas — Timed Live Viva Demonstration Script (8–10 Minutes)

> **Workspace Root:** `C:\Users\satya\OneDrive\Desktop\CodeAtlas`  
> **Demo Archives (Frozen & Ready):** [`sample-repositories/zips/`](../sample-repositories/zips/) (`java-sample-mini.zip`, `python-sample-mini.zip`, `mixed-polyglot-mini.zip`)

---

## 1. Pre-Demo Checklist (2 Minutes Before Viva Begins)

1. Confirm ports `8001`, `8080`, and `4173` (or `5173` in dev mode) are free.
2. Confirm `frontend/dist/` is freshly built (`npm run build` already verified in Phase 12).
3. Open **three PowerShell terminals** inside `C:\Users\satya\OneDrive\Desktop\CodeAtlas` and start the hardened stack:

- **Terminal 1 — FastAPI Python Engine (Hardened):**
  ```powershell
  $env:ENABLE_API_DOCS = "false"
  $env:ALLOW_WORKSPACE_PATH = "false"
  $env:INTERNAL_API_TOKEN = "codeatlas-viva-demo-token"
  cd python-service
  .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
  ```
- **Terminal 2 — Spring Boot Gateway (`prod` Profile):**
  ```powershell
  $env:JAVA_HOME = "C:\Program Files\Java\jdk-23"
  $env:SPRING_PROFILES_ACTIVE = "prod"
  $env:INTERNAL_API_TOKEN = "codeatlas-viva-demo-token"
  cd java-backend
  ..\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -f pom.xml spring-boot:run
  ```
- **Terminal 3 — Production Frontend Preview:**
  ```powershell
  $env:Path = "$PWD\.tools\node-v24.11.1-win-x64;" + $env:Path
  cd frontend
  npm run preview -- --host 127.0.0.1 --port 4173
  ```
4. Open Chrome to **`http://127.0.0.1:4173`**. Keep an invalid file (e.g., `README.md`) handy if showing Step 8 client error handling.

---

## 2. Step-by-Step Timed Walkthrough (Total: ~9 Minutes)

| Time | Route / Action | Exact Presenter Steps & Narration | Key Verification / Talking Point |
| :--- | :--- | :--- | :--- |
| **0:00–1:00** | **`/` (Overview) & `/settings`** | Point out the clean Dark Editorial Tech shell, `API UP` indicator, and open **Settings** briefly to show `Spring Boot Gateway: UP`, `SQLite Persistence: UP`, and `Python FastAPI Engine: UP` (all on loopback without cloud APIs). | Proves full 3-tier health check (`GET /health`) and local privacy. |
| **1:00–2:15** | **`/projects` — Upload Java Repo** | Navigate to **Projects**. Click **Choose ZIP File**, select `sample-repositories/zips/java-sample-mini.zip`, optionally name it `java-sample-mini`, click **Upload & Analyze**. | Point out status transition $\to$ `COMPLETED`, `Java (5)` badge, `26` nodes / `41` edges / `1` cycle in `Selected Project Details`. |
| **2:15–3:15** | **`/projects` — Upload Polyglot Repo** | Upload `sample-repositories/zips/mixed-polyglot-mini.zip`. Click **Open** on the `mixed-polyglot-mini` row to enter `/architecture`. | Highlights unified cross-language graph (`Java (3)` + `Python (4)`, `32` nodes, `50` edges, `2` cycles). |
| **3:15–4:45** | **`/architecture` — Graph, Inspector & `FE-1` Switch** | 1. Pan/zoom Cytoscape canvas and show **Detected Cycles (2)**.<br>2. Click `py-worker/worker/task_runner.py` to load **Node Inspector** (file path, `L1–L13`, `1 in · 2 out`, incoming/outgoing evidence).<br>3. Toggle **Granularity** (`File` $\to$ `All`) and filter **Language** (`Java Only` $\to$ `All`).<br>4. While `task_runner.py` is inspected, use the top-right **Active project** switcher to select `java-sample-mini`. | Demonstrates real-time inspection + `FE-1` fix (clean inspector reset with **zero stale 404 errors**). |
| **4:45–5:45** | **`/dependencies` — Tarjan SCC Cycles** | Open **Dependency Analysis** (`java-sample-mini` or `mixed-polyglot-mini`). Show Tarjan SCC cycles card (`BillingService.java <-> OrderService.java`) and sortable edge table with exact file/line evidence. | Click **Open in Map** to demonstrate cycle highlighting jump. |
| **5:45–6:45** | **`/metrics` — `INT-1` Edge Basis Switch** | Open **Code Metrics** on `java-sample-mini`. Note `depends_on (Files)` metrics (`File nodes`). Switch **Edge Basis** to `calls (Functions & Methods)` and then `implements (Classes & Interfaces)`. | Showcases `INT-1` fix: entity granularity, KPI cards, and table rows adapt cleanly (`BaseEntity` implementing `Identifiable`, method fan-in/out). |
| **6:45–7:50** | **`/impact` — Change Impact & Disclaimers** | Open **Change Impact** (`java-sample-mini`). Point out the amber **Potential Impact Set** warning banner. Select **Target Node** `Identifiable.java` and **Max Hops** `3 hops`. Expand `Dependency Path Evidence` on `OrderService.java`. | Highlights hop distance `1..3` (`4` affected components) and honest static-uncertainty framing. |
| **7:50–8:35** | **`/reports` — Preview & Export** | Open **Reports**. Show `Summary` top-coupled table and `Raw JSON` preview tab. Click **Export JSON** and **Export CSV**. | Show downloaded `.json` (schema v1.0.0) and `.csv` report ready for audits. |
| **8:35–9:15** | **`/projects` — Error Guard & Cleanup** | Select a non-ZIP file (e.g., `README.md`) to demonstrate immediate client `.zip` guard (`INVALID_FILE_TYPE`), optionally show **Delete Project** confirmation modal, and conclude. | Confirms graceful error recovery without UI crashes. |

---

## 3. Live Troubleshooting & Fallback Plan During Review

1. **Port Already In Use (`8080` / `8001` / `4173`):** Check running listeners with `Get-NetTCPConnection -LocalPort 8080` or stop stale processes (`Stop-Process -Id <pid>`). Alternatively switch Vite dev port with `npm run dev -- --port 5173`.
2. **Offline Maven Error:** Always include `-o` (`mvn.cmd -o -f pom.xml spring-boot:run`) and ensure `$env:JAVA_HOME` points to JDK `23` (`C:\Program Files\Java\jdk-23`) before launching Spring Boot.
3. **Browser Launch / Display Projector Issue:** All 8 verified full-resolution dark-theme screenshots (`docs/screenshots/01-overview.png` through `08-settings-health.png`) and recorded benchmark outputs (`tests/evaluation/results.json`) remain ready on disk as fallback visual evidence.
