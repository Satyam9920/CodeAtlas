package com.codeatlas.integration;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codeatlas.security.WorkspaceManager;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zaxxer.hikari.HikariDataSource;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.ServerSocket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class Phase4CEndToEndIntegrationTest {

    private static final String E2E_INTERNAL_TOKEN = "phase4c-e2e-internal-secret";
    private static Path testTempDir;
    private static DataSource staticDataSource;
    private static Process pythonProcess;
    private static int pythonPort;

    @BeforeAll
    static void startRealFastApiService() throws Exception {
        Path repoRoot = Path.of("..").toAbsolutePath().normalize();
        Path pythonServiceDir = repoRoot.resolve("python-service");
        Path venvPython = pythonServiceDir.resolve(".venv/Scripts/python.exe");
        if (!Files.isExecutable(venvPython)) {
            venvPython = pythonServiceDir.resolve(".venv/bin/python");
        }
        assumeTrue(Files.isExecutable(venvPython), "Python virtualenv is required for real FastAPI E2E test");

        Path base = Path.of("target/test-tmp").toAbsolutePath().normalize();
        Files.createDirectories(base);
        testTempDir = Files.createTempDirectory(base, "codeatlas-e2e-");

        try (ServerSocket socket = new ServerSocket(0)) {
            pythonPort = socket.getLocalPort();
        }

        ProcessBuilder pb = new ProcessBuilder(
                venvPython.toString(),
                "-m", "uvicorn", "app.main:app",
                "--host", "127.0.0.1",
                "--port", String.valueOf(pythonPort)
        );
        pb.directory(pythonServiceDir.toFile());
        pb.environment().put("INTERNAL_API_TOKEN", E2E_INTERNAL_TOKEN);
        pb.redirectErrorStream(true);
        pb.redirectOutput(testTempDir.resolve("uvicorn.log").toFile());
        pythonProcess = pb.start();

        boolean ready = waitForHealth(pythonPort, 20_000L);
        if (!ready) {
            String log = Files.exists(testTempDir.resolve("uvicorn.log"))
                    ? Files.readString(testTempDir.resolve("uvicorn.log"))
                    : "<no log>";
            throw new IllegalStateException("FastAPI service did not become healthy in time. Log:\n" + log);
        }
    }

    @AfterAll
    static void stopServicesAndCleanup() throws IOException {
        if (pythonProcess != null) {
            pythonProcess.destroyForcibly();
            try {
                pythonProcess.waitFor(5, TimeUnit.SECONDS);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
        if (staticDataSource instanceof HikariDataSource hikari) {
            hikari.close();
        }
        if (testTempDir != null && Files.exists(testTempDir)) {
            try (Stream<Path> walk = Files.walk(testTempDir)) {
                walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                    try {
                        Files.deleteIfExists(p);
                    } catch (IOException ignored) {
                    }
                });
            }
        }
    }

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("codeatlas.db-path", () -> testTempDir.resolve("e2e-codeatlas.db").toString());
        registry.add("codeatlas.temp-dir", () -> testTempDir.resolve("e2e-workspaces").toString());
        registry.add(
                "codeatlas.schema-path",
                () -> Path.of("..").toAbsolutePath().normalize()
                        .resolve("shared/graph-schema/graph.v1.schema.json").toString()
        );
        registry.add("codeatlas.python-service.base-url", () -> "http://127.0.0.1:" + pythonPort);
        registry.add("codeatlas.python-service.internal-token", () -> E2E_INTERNAL_TOKEN);
        registry.add("codeatlas.python-service.connect-timeout-ms", () -> "3000");
        registry.add("codeatlas.python-service.read-timeout-ms", () -> "15000");
    }

    @Autowired
    void captureDataSource(DataSource dataSource) {
        staticDataSource = dataSource;
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private WorkspaceManager workspaceManager;

    @Test
    void healthReportsBothDatabaseAndRealPythonServiceUp() throws Exception {
        mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("UP")))
                .andExpect(jsonPath("$.database", is("UP")))
                .andExpect(jsonPath("$.python_service", is("UP")));

        // Direct unauthenticated call to FastAPI internal endpoint must be rejected with 401
        HttpURLConnection unauth = (HttpURLConnection)
                new URL("http://127.0.0.1:" + pythonPort + "/internal/metrics").openConnection();
        unauth.setRequestMethod("POST");
        unauth.setDoOutput(true);
        unauth.setRequestProperty("Content-Type", "application/json");
        try (var os = unauth.getOutputStream()) {
            os.write("{}".getBytes(StandardCharsets.UTF_8));
        }
        assertEquals(401, unauth.getResponseCode());
    }

    @Test
    void analyzesJavaPythonAndMixedRepositoriesEndToEndWithMetricsImpactAndReports() throws Exception {
        Path sampleRepos = Path.of("..").toAbsolutePath().normalize().resolve("sample-repositories");

        // 1. Python-only repository
        MockMultipartFile pyZip = new MockMultipartFile(
                "file", "python-sample-mini.zip", "application/zip",
                zipDirectory(sampleRepos.resolve("python-sample-mini")));

        MvcResult pyRes = mockMvc.perform(multipart("/api/projects").file(pyZip).param("projectName", "Python Mini"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andExpect(jsonPath("$.language_summary.python_files", is(5)))
                .andExpect(jsonPath("$.language_summary.java_files", is(0)))
                .andExpect(jsonPath("$.summary_counts.nodes", is(22)))
                .andExpect(jsonPath("$.summary_counts.edges", is(35)))
                .andExpect(jsonPath("$.summary_counts.cycles", is(1)))
                .andReturn();
        String pyProjectId = objectMapper.readTree(pyRes.getResponse().getContentAsString()).get("project_id").asText();

        mockMvc.perform(get("/api/projects/{id}/metrics", pyProjectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.cycle_count", is(1)))
                .andExpect(jsonPath("$.cycles[0].members", containsInAnyOrder("app/audit.py", "app/auth.py")));

        mockMvc.perform(get("/api/projects/{id}/impact", pyProjectId)
                        .param("nodeId", "app/models.py")
                        .param("maxHops", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_impacted_nodes", is(3)))
                .andExpect(jsonPath("$.impacted_nodes[0].node_id", is("app/auth.py")));

        // 2. Java-only repository normalized with depends_on + SCC via Python
        MockMultipartFile javaZip = new MockMultipartFile(
                "file", "java-sample-mini.zip", "application/zip",
                zipDirectory(sampleRepos.resolve("java-sample-mini")));

        MvcResult javaRes = mockMvc.perform(multipart("/api/projects").file(javaZip).param("projectName", "Java Mini"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.summary_counts.nodes", is(26)))
                .andExpect(jsonPath("$.summary_counts.edges", is(41)))
                .andExpect(jsonPath("$.summary_counts.cycles", is(1)))
                .andReturn();
        String javaProjectId = objectMapper.readTree(javaRes.getResponse().getContentAsString()).get("project_id").asText();

        mockMvc.perform(get("/api/projects/{id}/metrics", javaProjectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.cycle_count", is(1)));

        // 3. Mixed polyglot repository
        MockMultipartFile mixedZip = new MockMultipartFile(
                "file", "mixed-polyglot-mini.zip", "application/zip",
                zipDirectory(sampleRepos.resolve("mixed-polyglot-mini")));

        MvcResult mixedRes = mockMvc.perform(multipart("/api/projects").file(mixedZip).param("projectName", "Mixed Mini"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.language_summary.java_files", is(3)))
                .andExpect(jsonPath("$.language_summary.python_files", is(4)))
                .andExpect(jsonPath("$.summary_counts.cycles", is(2)))
                .andReturn();
        String mixedProjectId = objectMapper.readTree(mixedRes.getResponse().getContentAsString()).get("project_id").asText();

        mockMvc.perform(get("/api/projects/{id}/graph", mixedProjectId)
                        .param("granularity", "file")
                        .param("edgeKind", "depends_on"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nodes", hasSize(7)))
                .andExpect(jsonPath("$.edges", hasSize(6)));

        mockMvc.perform(get("/api/projects/{id}/metrics", mixedProjectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.cycle_count", is(2)))
                .andExpect(jsonPath("$.summary.nodes_in_cycles", is(4)));

        mockMvc.perform(get("/api/projects/{id}/impact", mixedProjectId)
                        .param("nodeId", "py-worker/worker/base_job.py")
                        .param("maxHops", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_impacted_nodes", is(2)));

        mockMvc.perform(get("/api/projects/{id}/report", mixedProjectId).param("format", "json"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("codeatlas-report-" + mixedProjectId + ".json")))
                .andExpect(jsonPath("$.summary.cycle_count", is(2)))
                .andExpect(jsonPath("$.cycles", hasSize(2)));

        mockMvc.perform(get("/api/projects/{id}/report", mixedProjectId).param("format", "csv"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("codeatlas-report-" + mixedProjectId + ".csv")))
                .andExpect(content().string(containsString("NODE_METRIC")));

        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());
    }

    @Test
    void partialMalformedPythonFilePersistsDiagnosticsAndRetrievesThemViaGetProject() throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            addZipEntry(zos, "app/ok.py", "def ok():\n    return 1\n");
            addZipEntry(zos, "app/broken.py", "def broken(:\n    pass\n");
        }
        MockMultipartFile zip = new MockMultipartFile("file", "partial-py.zip", "application/zip", baos.toByteArray());

        MvcResult res = mockMvc.perform(multipart("/api/projects").file(zip))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andExpect(jsonPath("$.diagnostics.warnings", hasSize(1)))
                .andExpect(jsonPath("$.diagnostics.warnings[0].category", is("MALFORMED_FILE")))
                .andReturn();

        JsonNode created = objectMapper.readTree(res.getResponse().getContentAsString());
        String projectId = created.get("project_id").asText();

        mockMvc.perform(get("/api/projects/{id}", projectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.diagnostics.warnings", hasSize(1)))
                .andExpect(jsonPath("$.diagnostics.warnings[0].file_path", is("app/broken.py")));

        assertTrue(Files.list(workspaceManager.getTempRoot()).count() == 0);
    }

    private static boolean waitForHealth(int port, long timeoutMs) {
        long deadline = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < deadline) {
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL("http://127.0.0.1:" + port + "/health").openConnection();
                conn.setConnectTimeout(500);
                conn.setReadTimeout(500);
                if (conn.getResponseCode() == 200) {
                    return true;
                }
            } catch (IOException ignored) {
            }
            try {
                Thread.sleep(250);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        return false;
    }

    private static byte[] zipDirectory(Path root) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos); Stream<Path> walk = Files.walk(root)) {
            List<Path> files = walk.filter(Files::isRegularFile).sorted().toList();
            for (Path file : files) {
                String rel = root.relativize(file).toString().replace('\\', '/');
                zos.putNextEntry(new ZipEntry(rel));
                zos.write(Files.readAllBytes(file));
                zos.closeEntry();
            }
        }
        return baos.toByteArray();
    }

    private static void addZipEntry(ZipOutputStream zos, String name, String content) throws IOException {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(content.getBytes(StandardCharsets.UTF_8));
        zos.closeEntry();
    }
}
