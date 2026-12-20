package com.codeatlas.integration;

import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codeatlas.entity.AnalysisRunEntity;
import com.codeatlas.entity.ProjectEntity;
import com.codeatlas.exception.ConflictException;
import com.codeatlas.parser.java.model.GraphDocument;
import com.codeatlas.parser.java.model.GraphEdge;
import com.codeatlas.parser.java.model.GraphNode;
import com.codeatlas.parser.java.model.ProjectMetadata;
import com.codeatlas.repository.AnalysisRunRepository;
import com.codeatlas.repository.GraphEdgeRepository;
import com.codeatlas.repository.GraphNodeRepository;
import com.codeatlas.repository.ProjectRepository;
import com.codeatlas.security.WorkspaceManager;
import com.codeatlas.service.GraphPersistenceService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.zaxxer.hikari.HikariDataSource;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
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
class Phase4CFailureHandlingTest {

    private enum StubMode {
        SUCCESS,
        TIMEOUT,
        MALFORMED_JSON,
        INVALID_GRAPH,
        SERVICE_503
    }

    private static Path testTempDir;
    private static DataSource staticDataSource;
    private static HttpServer controllableServer;
    private static ExecutorService stubExecutor;
    private static int stubPort;
    private static final AtomicReference<StubMode> MODE = new AtomicReference<>(StubMode.SUCCESS);
    private static final AtomicBoolean HEALTH_UP = new AtomicBoolean(true);

    @BeforeAll
    static void startControllableStubServer() throws IOException {
        Path base = Path.of("target/test-tmp").toAbsolutePath().normalize();
        Files.createDirectories(base);
        testTempDir = Files.createTempDirectory(base, "codeatlas-fail-");

        ObjectMapper mapper = new ObjectMapper();
        controllableServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        stubExecutor = Executors.newFixedThreadPool(4);
        controllableServer.setExecutor(stubExecutor);
        stubPort = controllableServer.getAddress().getPort();

        controllableServer.createContext("/health", exchange -> {
            if (HEALTH_UP.get()) {
                writeJson(exchange, 200, "{\"status\":\"UP\",\"service\":\"codeatlas-python-service\"}");
            } else {
                writeJson(exchange, 503, "{\"status\":\"DOWN\"}");
            }
        });

        controllableServer.createContext("/internal/analyze", exchange -> {
            JsonNode req = mapper.readTree(exchange.getRequestBody());
            String projectId = req.get("project_id").asText();
            String runId = req.path("run_id").asText("run_stub");

            switch (MODE.get()) {
                case SUCCESS -> {
                    Map<String, Object> graph = new LinkedHashMap<>();
                    graph.put("schema_version", "1.0.0");
                    graph.put("project_id", projectId);
                    graph.put("project_metadata", Map.of("name", "Healthy Project", "languages", List.of("python")));
                    graph.put("nodes", List.of(
                            nodeMap("project::" + projectId, projectId, "project", "system", null, null, null),
                            nodeMap("app.py", "app.py", "file", "python", "app.py", 1, 2)
                    ));
                    graph.put("edges", List.of(
                            Map.of(
                                    "source", "project::" + projectId,
                                    "target", "app.py",
                                    "kind", "contains",
                                    "evidence_file", "app.py",
                                    "evidence_line", 1,
                                    "confidence", "static"
                            )
                    ));
                    Map<String, Object> resp = new LinkedHashMap<>();
                    resp.put("schema_version", "1.0.0");
                    resp.put("project_id", projectId);
                    resp.put("run_id", runId);
                    resp.put("graph", graph);
                    resp.put("cycles", List.of());
                    resp.put("node_metrics", List.of());
                    resp.put("summary", Map.of("total_nodes", 2, "total_edges", 1, "cycle_count", 0));
                    resp.put("diagnostics", Map.of("warnings", List.of(), "parsed_python_files", 1, "failed_python_files", 0));
                    resp.put("caveat", "Metrics indicate structural review candidates, not proof of poor design.");
                    writeJson(exchange, 200, mapper.writeValueAsString(resp));
                }
                case TIMEOUT -> {
                    try {
                        Thread.sleep(1000);
                    } catch (InterruptedException ignored) {
                        Thread.currentThread().interrupt();
                    }
                    writeJson(exchange, 200, "{}");
                }
                case MALFORMED_JSON -> writeJson(exchange, 200, "{broken-json");
                case INVALID_GRAPH -> {
                    // Missing required project_metadata and invalid empty nodes violates GraphSchemaValidator
                    String bad = String.format(
                            "{\"schema_version\":\"1.0.0\",\"project_id\":\"%s\",\"run_id\":\"%s\","
                                    + "\"graph\":{\"schema_version\":\"1.0.0\",\"project_id\":\"%s\","
                                    + "\"project_metadata\":{\"name\":\"Bad\",\"languages\":[\"python\"]},"
                                    + "\"nodes\":[],\"edges\":[]},"
                                    + "\"cycles\":[],\"node_metrics\":[],\"summary\":{},\"diagnostics\":{}}",
                            projectId, runId, projectId);
                    writeJson(exchange, 200, bad);
                }
                case SERVICE_503 -> writeJson(exchange, 503, "{\"detail\":\"Service unavailable\"}");
            }
        });
        controllableServer.start();
    }

    @AfterAll
    static void tearDown() throws IOException {
        if (controllableServer != null) {
            controllableServer.stop(0);
        }
        if (stubExecutor != null) {
            stubExecutor.shutdownNow();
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
        registry.add("codeatlas.db-path", () -> testTempDir.resolve("fail-codeatlas.db").toString());
        registry.add("codeatlas.temp-dir", () -> testTempDir.resolve("fail-workspaces").toString());
        registry.add(
                "codeatlas.schema-path",
                () -> Path.of("..").toAbsolutePath().normalize()
                        .resolve("shared/graph-schema/graph.v1.schema.json").toString()
        );
        registry.add("codeatlas.python-service.base-url", () -> "http://127.0.0.1:" + stubPort);
        registry.add("codeatlas.python-service.connect-timeout-ms", () -> "500");
        registry.add("codeatlas.python-service.read-timeout-ms", () -> "400");
        registry.add("codeatlas.python-service.health-timeout-ms", () -> "400");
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

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private AnalysisRunRepository runRepository;

    @Autowired
    private GraphNodeRepository nodeRepository;

    @Autowired
    private GraphEdgeRepository edgeRepository;

    @Autowired
    private GraphPersistenceService persistenceService;

    @BeforeEach
    void resetMode() {
        MODE.set(StubMode.SUCCESS);
        HEALTH_UP.set(true);
    }

    @Test
    void failedTimeoutInvalidResponseAndUnavailableNeverCorruptPreviouslySavedProjects() throws Exception {
        // 1. Persist a healthy project first
        MockMultipartFile validZip = pythonZip("healthy.zip", "app.py", "x = 1\n");
        MvcResult okResult = mockMvc.perform(multipart("/api/projects").file(validZip).param("projectName", "Healthy"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andReturn();
        String healthyProjectId = objectMapper.readTree(okResult.getResponse().getContentAsString())
                .get("project_id").asText();
        String healthyRunId = objectMapper.readTree(okResult.getResponse().getContentAsString())
                .get("run_id").asText();

        // 2. Simulate timeout -> 504, run recorded FAILED, workspace cleaned
        MODE.set(StubMode.TIMEOUT);
        mockMvc.perform(multipart("/api/projects").file(pythonZip("timeout.zip", "app.py", "x = 2\n")))
                .andExpect(status().isGatewayTimeout())
                .andExpect(jsonPath("$.error_code", is("PYTHON_SERVICE_TIMEOUT")));
        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());

        // 3. Simulate malformed JSON -> 502, workspace cleaned
        MODE.set(StubMode.MALFORMED_JSON);
        mockMvc.perform(multipart("/api/projects").file(pythonZip("badjson.zip", "app.py", "x = 3\n")))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error_code", is("INVALID_PYTHON_RESPONSE")));
        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());

        // 4. Simulate schema-invalid graph -> 422, workspace cleaned
        MODE.set(StubMode.INVALID_GRAPH);
        mockMvc.perform(multipart("/api/projects").file(pythonZip("badschema.zip", "app.py", "x = 4\n")))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error_code", is("SCHEMA_VALIDATION_FAILED")));
        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());

        // 5. Simulate Python health down + service 503 -> /health DEGRADED and upload 502
        HEALTH_UP.set(false);
        MODE.set(StubMode.SERVICE_503);
        mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("DEGRADED")))
                .andExpect(jsonPath("$.python_service", is("DOWN")));

        mockMvc.perform(multipart("/api/projects").file(pythonZip("down.zip", "app.py", "x = 5\n")))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.error_code", is("PYTHON_SERVICE_ERROR")));
        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());

        // Verify previously saved healthy project & run remain untouched and queryable
        mockMvc.perform(get("/api/projects/{id}", healthyProjectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andExpect(jsonPath("$.summary_counts.nodes", is(2)))
                .andExpect(jsonPath("$.summary_counts.edges", is(1)));

        mockMvc.perform(get("/api/projects/{id}/graph", healthyProjectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_matching_nodes", is(2)));

        assertEquals(2L, nodeRepository.countByRunId(healthyRunId));
        assertEquals(1L, edgeRepository.countByRunId(healthyRunId));

        // Verify failed runs cannot serve metrics or reports
        List<ProjectEntity> allProjects = projectRepository.findAll(20, 0);
        ProjectEntity failedProj = allProjects.stream()
                .filter(p -> "FAILED".equals(p.status()))
                .findFirst()
                .orElseThrow();
        assertEquals(0L, nodeRepository.countByRunId(
                runRepository.findLatestByProjectId(failedProj.id()).orElseThrow().id()));

        mockMvc.perform(get("/api/projects/{id}/metrics", failedProj.id()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("ANALYSIS_NOT_COMPLETED")));
    }

    @Test
    void preventsDuplicatePersistenceForAlreadyCompletedRun() {
        String projectId = "proj_dup_guard";
        String runId = "run_dup_guard";
        String now = Instant.now().toString();

        projectRepository.insert(new ProjectEntity(projectId, "Dup Guard", now, "{}", "RUNNING"));
        runRepository.insert(new AnalysisRunEntity(runId, projectId, now, null, "RUNNING", "1.0.0", null));

        GraphDocument doc = new GraphDocument(
                "1.0.0",
                projectId,
                new ProjectMetadata("Dup Guard", List.of("python"), "zip", 1, null, null),
                List.of(
                        new GraphNode("project::" + projectId, projectId, "project", "system", null, null, null),
                        new GraphNode("a.py", "a.py", "file", "python", "a.py", 1, 1)
                ),
                List.of(new GraphEdge("project::" + projectId, "a.py", "contains", "a.py", 1, "static"))
        );

        persistenceService.saveGraphResult(projectId, runId, doc, List.of(), 1, 0);

        ConflictException conflict = assertThrows(ConflictException.class, () ->
                persistenceService.saveGraphResult(projectId, runId, doc, List.of(), 1, 0));
        assertEquals("DUPLICATE_ANALYSIS_RUN", conflict.getErrorCode());

        projectRepository.deleteById(projectId);
    }

    private static MockMultipartFile pythonZip(String zipName, String entryPath, String content) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            zos.putNextEntry(new ZipEntry(entryPath));
            zos.write(content.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
        }
        return new MockMultipartFile("file", zipName, "application/zip", baos.toByteArray());
    }

    private static Map<String, Object> nodeMap(
            String id, String name, String kind, String language, String filePath, Integer start, Integer end) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("name", name);
        m.put("kind", kind);
        m.put("language", language);
        m.put("file_path", filePath);
        m.put("start_line", start);
        m.put("end_line", end);
        return m;
    }

    private static void writeJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }
}
