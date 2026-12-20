# CodeAtlas Production & Deployment Guide

This guide documents how to build, configure, and run **CodeAtlas** in production-like environments while preserving all security boundaries.

---

## 1. Deployment Architecture

```text
[Browser / Client]
       │ HTTPS
       ▼
[Reverse Proxy (Nginx / Caddy)]
  ├── Static UI   ──▶ frontend/dist/
  └── API /health ──▶ [Spring Boot Gateway :8080] (SPRING_PROFILES_ACTIVE=prod)
                             │
                             ├── SQLite WAL DB (CODEATLAS_DB_PATH)
                             ├── Isolated Workspaces (CODEATLAS_TEMP_DIR, auto-cleaned)
                             └── Loopback HTTP (127.0.0.1:8001) ──▶ [FastAPI Engine]
```

**Security principle:** Only the reverse proxy should be exposed publicly. Keep the Python FastAPI service bound to `127.0.0.1:8001` (or an internal private subnet) and never expose SQLite database files or workspace directories over HTTP.

---

## 2. Production Build Steps

### A. Frontend Static Bundle
```powershell
$env:Path = "C:\Users\satya\OneDrive\Desktop\CodeAtlas\.tools\node-v24.11.1-win-x64;" + $env:Path
cd C:\Users\satya\OneDrive\Desktop\CodeAtlas\frontend
$env:VITE_API_BASE_URL = "https://codeatlas.example.com"   # or http://localhost:8080 for local preview
npm run build
```
Serve `frontend/dist/` from your static web server / CDN / Nginx location block (with SPA fallback to `index.html`). For local verification of the production bundle:
```powershell
npm run preview -- --host 127.0.0.1 --port 4173
```

### B. Spring Boot Backend (`java-backend/`)
1. Activate the production Spring profile:
   - `SPRING_PROFILES_ACTIVE=prod` (enables graceful shutdown, proxy forward-header handling, response compression, and suppressed whitelabel errors).
2. Configure environment variables (see `.env.example`):
   - `SERVER_PORT=8080`
   - `CORS_ALLOWED_ORIGINS=https://codeatlas.example.com` (never use `*` in production)
   - `PYTHON_SERVICE_URL=http://127.0.0.1:8001`
   - `INTERNAL_API_TOKEN=<random-shared-secret>` (when set, Spring Boot automatically sends `X-Internal-Token` to FastAPI `/internal/*` endpoints)
   - `CODEATLAS_DB_PATH=/var/lib/codeatlas/codeatlas.db`
   - `CODEATLAS_TEMP_DIR=/var/tmp/codeatlas-workspaces`
   - `CODEATLAS_SCHEMA_PATH=../shared/graph-schema/graph.v1.schema.json` (or absolute path to `graph.v1.schema.json`)
3. Launch using JDK 25:
   ```powershell
   $env:JAVA_HOME = "C:\path\to\jdk-25" # Replace with your JDK 25 installation path.
   $env:SPRING_PROFILES_ACTIVE = "prod"
   cd C:\Users\satya\OneDrive\Desktop\CodeAtlas\java-backend
   ..\.tools\apache-maven-3.9.9\bin\mvn.cmd -f pom.xml spring-boot:run
   ```

### C. Python FastAPI Engine (`python-service/`)
1. Use `python-service/.venv` (Python 3.14.10) or equivalent pinned dependencies from `python-service/requirements.txt`.
2. Harden runtime environment variables (`python-service/.env.example`):
   - `PYTHON_SERVICE_HOST=127.0.0.1`
   - `PYTHON_SERVICE_PORT=8001`
   - `APP_ENV=production` (fails safely on startup if `INTERNAL_API_TOKEN` is missing; you can also enforce via `REQUIRE_INTERNAL_TOKEN=true`)
   - `ENABLE_API_DOCS=false` (disables `/docs`, `/redoc`, `/openapi.json` on hardened internal instances)
   - `INTERNAL_API_TOKEN=<random-shared-secret>` (required in production on both Spring Boot `prod` profile and FastAPI `APP_ENV=production`; enforces matching `X-Internal-Token` on all `/internal/*` endpoints while `/health` remains unauthenticated)
   - `ALLOW_WORKSPACE_PATH=false` (keeps directory-based `workspace_path` input disabled in favor of inline `python_files` payloads from Spring Boot)
   - `ALLOWED_WORKSPACE_ROOT=` (if `ALLOW_WORKSPACE_PATH=true`, must point to a dedicated root directory inside which all `workspace_path` targets are strictly confined)
   - `LOG_LEVEL=INFO`
3. Launch Uvicorn:
   ```powershell
   cd C:\Users\satya\OneDrive\Desktop\CodeAtlas\python-service
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
   ```

---

## 3. Reverse Proxy & Operations Checklist

- **Upload Limit Alignment:** Keep reverse-proxy body limits at or above `110 MB` (`client_max_body_size 110m;` in Nginx, aligned with `spring.servlet.multipart.max-request-size=110MB`) so Spring Boot's `ZipSecurityValidator` (`100 MB` archive limit) can return structured JSON `413 UPLOAD_TOO_LARGE` responses.
- **Health Checks:** Monitor `GET /health` on Spring Boot (`status == "UP"`, `database == "UP"`, `python_service == "UP"`).
- **Backups:** Back up the SQLite database file (`CODEATLAS_DB_PATH`) cleanly using SQLite `.backup` or scheduled snapshots; temporary extracted repositories in `CODEATLAS_TEMP_DIR` are ephemeral and always deleted in `finally` blocks.
- **Secret Hygiene:** Never commit `.env`, `.env.*` (except `*.example`), TLS keys (`*.key`, `*.pem`), or local SQLite database files.
