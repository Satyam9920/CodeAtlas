# CodeAtlas — Security & ZIP Upload Validation Specification

> **Primary Reference:** `CodeAtlas_Final_Year_Project_Guide (1).pdf` (Section 15) & OWASP File Upload Cheat Sheet.

---

## 1. Threat Model for Untrusted Repository Uploads

Because CodeAtlas accepts `.zip` archives from users, every uploaded archive must be treated as **untrusted input**:
1. **Arbitrary Code Execution:** Malicious `pom.xml` plugins, `setup.py` code, or source files must never be executed or compiled.
2. **Zip Slip (Path Traversal):** Archive entries containing `../../etc/passwd` or Windows drive paths (`C:\...`, `..\`) attempting to write outside the temporary workspace.
3. **Zip Bomb (Decompression Bomb):** Small `.zip` file decompressing into gigabytes of data or millions of tiny files, exhausting disk or RAM.
4. **Symlink / Special File Attacks:** Archive entries representing symbolic links pointing outside the workspace.
5. **Path & Stack-Trace Disclosure:** Error responses revealing internal host directories or library stack traces.

---

## 2. Mandatory Validation Controls (Spring Boot `ZipSecurityValidator`)

| Control | Enforcement Rule | Rejection Behavior |
| :--- | :--- | :--- |
| **Non-empty & Extension** | File must be non-empty and end with `.zip` (case-insensitive). | HTTP `400 Bad Request` |
| **Magic Bytes Check** | First 4 bytes must match standard ZIP signature (`50 4B 03 04` or empty archive check rejected as no source files). | HTTP `400 Bad Request` |
| **Compressed Size Cap** | `file.getSize() <= MAX_UPLOAD_SIZE_MB * 1024 * 1024` (default `100 MB`). | HTTP `413 Payload Too Large` |
| **Entry Count Cap** | Stop extraction if entry count exceeds `MAX_ZIP_ENTRIES` (default `5000`). | HTTP `413 Payload Too Large` |
| **Path Traversal (Zip Slip)** | Resolve `workspaceRoot.resolve(entryName).normalize()`; reject immediately if `!resolved.startsWith(workspaceRoot)` or entry is symlink. | HTTP `400 Bad Request` + abort & delete workspace |
| **Uncompressed Size & Ratio** | Stream-count bytes during extraction (do **not** trust `ZipEntry.getSize()` header alone); abort if total uncompressed source bytes $> 250\text{ MB}$ (`MAX_UNCOMPRESSED_SIZE_MB`) or compression ratio $> 100:1$. | HTTP `413 Payload Too Large` + abort & delete workspace |
| **Extension Allowlist on Disk** | Only write supported `.java` and `.py` files (up to `MAX_SINGLE_FILE_SIZE_KB`) to the temp workspace; ignore binaries, executables, `.class`, `.jar`, `.pyc`, `.git/`, `node_modules/`, `target/`. | Skip non-source entries safely |
| **Isolated Workspace & Cleanup** | Extract into `<CODEATLAS_TEMP_DIR>/<server-generated-uuid>/`; delete recursively inside a `finally` block right after analysis finishes or fails. | Guaranteed cleanup |
| **Static-Only Parsing** | JavaParser parses AST without invoking `javac`/Maven; Python `ast.parse()` reads UTF-8 text without `exec`/`eval`/`importlib`. | Zero code execution |
| **Sanitized Errors** | Catch internal exceptions, log server-side with `run_id`, return generic safe error messages to clients. | No host paths/stack traces exposed |
| **Internal Service Hardening (`SEC-1`)** | FastAPI binds to `127.0.0.1:8001` by default, enforces constant-time `X-Internal-Token` when `INTERNAL_API_TOKEN` is set, fails safely at startup if missing in `APP_ENV=production` / Spring `prod` profile, disables `workspace_path` (`ALLOW_WORKSPACE_PATH=false`), and confines/blocks symlinks beneath `ALLOWED_WORKSPACE_ROOT`. | HTTP `401` / `403` / startup fail-fast |
