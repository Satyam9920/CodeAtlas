# CodeAtlas Java Backend (Phases 4A & 4C — Spring Boot + SQLite + JavaParser + FastAPI Integration)

Spring Boot 3.5.16 backend (`Java 25`, `Maven 3.9.9`) providing secure repository ZIP upload, SQLite persistence, JavaParser AST integration, FastAPI Python analysis client, schema validation, and project/graph/metrics/impact/report REST APIs.

---

## 1. Layered Package Structure (`src/main/java/com/codeatlas/`)

| Package | Responsibility |
| :--- | :--- |
| `config/` | `CodeAtlasProperties` (`codeatlas.*` upload, DB, schema, and `python-service` timeouts/URL) & `SqliteConfig` (DB/temp directory setup and WAL pragma initialization). |
| `client/python/` | `PythonAnalysisClient` & `PythonServiceDtos` (`RestClient` HTTP layer with configurable URL, connect/read timeouts, response validation, and `502`/`504`/`4xx` error mapping). |
| `controller/` | `HealthController`, `ProjectController`, and `GraphController` exposing `/health`, `/api/projects/**`, `/graph`, `/nodes`, `/metrics`, `/impact`, and `/report`. |
| `service/` | `ProjectService` (upload orchestration, JavaParser + FastAPI integration, run history), `GraphPersistenceService` (`@Transactional` SQLite save & filtered graph/metrics/impact/report retrieval), and `GraphSchemaValidator` (Draft 2020-12 schema + semantic validation). |
| `security/` | `ZipSecurityValidator` (Zip Slip, symlinks, zip bombs, entry/size caps, duplicate paths, UTF-8 text checks) and `WorkspaceManager` (UUID isolated directories + `finally` cleanup). |
| `repository/` | Spring `JdbcTemplate` repositories for `projects`, `analysis_runs`, `nodes`, `edges`, and `metrics`. |
| `entity/` | Immutable Java records mapping to the 5 SQLite tables. |
| `dto/` | REST response records (`ProjectResponse`, `ProjectSummaryResponse`, `AnalysisRunResponse`, `GraphQueryResponse`, `NodeDetailResponse`, `ApiErrorResponse`). |
| `exception/` | Typed HTTP exceptions (`400`, `404`, `409`, `413`, `422`, `502`, `504`) and `GlobalExceptionHandler` returning sanitized error responses. |
| `parser/java/` | JavaParser `JavaSourceParser` (`class`, `interface`, `enum` → `class`, `record` → `class`, `@interface` → `interface`, and `import static` resolution; skips runtime reflection and anonymous enum-constant bodies). |

---

## 2. Database Schema (`src/main/resources/schema.sql`)

Initialized automatically in SQLite with `PRAGMA foreign_keys = ON` on every pooled connection:
- `projects` (`id`, `name`, `created_at`, `language_summary`, `status`)
- `analysis_runs` (`id`, `project_id`, `started_at`, `finished_at`, `status`, `schema_version`, `error_summary`)
- `nodes` (`id`, `run_id`, `stable_key`, `name`, `kind`, `language`, `file_path`, `start_line`, `end_line`, `metadata_json`)
- `edges` (`id`, `run_id`, `source_id`, `target_id`, `kind`, `evidence_file`, `evidence_line`, `confidence`, `derived_from_json`)
- `metrics` (`id`, `run_id`, `metric_name`, `subject_id`, `value`, `details_json`)

---

## 3. Running Builds & Tests (Java 25 Default / Java 23 Supported)

CodeAtlas supports both **Java 25** (default Maven profile `java25`, `--release 25`, outputs to `java-backend\target\`) and **Java 23** (profile `-Pjava23`, `--release 23`, outputs to `java-backend\target-java23\`). Always run `clean` when switching Java versions or profiles so incompatible `.class` files are never reused.

From the CodeAtlas project root (`C:\Users\satya\OneDrive\Desktop\CodeAtlas`):

- **Java 25 (Default):**
  ```powershell
  $env:JAVA_HOME = "C:\path\to\jdk-25" # Replace with your JDK 25 installation path.
  .\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -f java-backend\pom.xml clean test
  ```

- **Java 23 (`-Pjava23`):**
  ```powershell
  $env:JAVA_HOME = "C:\Program Files\Java\jdk-23" # Replace with your JDK 23 installation path.
  .\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -Pjava23 -f java-backend\pom.xml clean test
  ```

- **Package / Run Gateway (`spring-boot:run`):**
  ```powershell
  # Java 25 (default)
  .\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -f java-backend\pom.xml clean package
  .\.tools\apache-maven-3.9.9\bin\mvn.cmd -f java-backend\pom.xml spring-boot:run

  # Java 23
  .\.tools\apache-maven-3.9.9\bin\mvn.cmd -o -Pjava23 -f java-backend\pom.xml clean package
  .\.tools\apache-maven-3.9.9\bin\mvn.cmd -Pjava23 -f java-backend\pom.xml spring-boot:run
  ```
