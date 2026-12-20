package com.codeatlas.integration;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codeatlas.config.CodeAtlasProperties;
import com.codeatlas.entity.AnalysisRunEntity;
import com.codeatlas.entity.ProjectEntity;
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
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class CodeAtlasBackendIntegrationTest {

    private static Path testTempDir;
    private static DataSource staticDataSource;
    private static HttpServer pythonStubServer;

    @BeforeAll
    static void initTempDirAndPythonStub() throws IOException {
        Path base = Path.of("target/test-tmp").toAbsolutePath().normalize();
        Files.createDirectories(base);
        testTempDir = Files.createTempDirectory(base, "codeatlas-it-");

        ObjectMapper mapper = new ObjectMapper();
        pythonStubServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        pythonStubServer.createContext("/health", exchange -> {
            byte[] bytes = "{\"status\":\"UP\",\"service\":\"codeatlas-python-service\"}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        pythonStubServer.createContext("/internal/analyze", exchange -> {
            JsonNode req = mapper.readTree(exchange.getRequestBody());
            JsonNode javaGraph = req.get("java_graph");
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("schema_version", "1.0.0");
            resp.put("project_id", req.get("project_id").asText());
            resp.put("run_id", req.path("run_id").asText(null));
            resp.put("graph", javaGraph);
            resp.put("cycles", List.of());
            resp.put("node_metrics", List.of());
            resp.put("summary", Map.of(
                    "total_nodes", javaGraph.get("nodes").size(),
                    "total_edges", javaGraph.get("edges").size(),
                    "cycle_count", 0
            ));
            resp.put("diagnostics", Map.of(
                    "warnings", List.of(),
                    "parsed_python_files", 0,
                    "failed_python_files", 0
            ));
            resp.put("caveat", "Metrics indicate structural review candidates, not proof of poor design.");
            byte[] bytes = mapper.writeValueAsBytes(resp);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        pythonStubServer.start();
    }

    @AfterAll
    static void cleanupIsolatedDatabase() throws IOException {
        if (pythonStubServer != null) {
            pythonStubServer.stop(0);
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
    static void configureIsolatedTestDatabase(DynamicPropertyRegistry registry) {
        registry.add("codeatlas.db-path", () -> testTempDir.resolve("test-codeatlas.db").toString());
        registry.add("codeatlas.temp-dir", () -> testTempDir.resolve("test-workspaces").toString());
        registry.add(
                "codeatlas.schema-path",
                () -> Path.of("..").toAbsolutePath().normalize()
                        .resolve("shared/graph-schema/graph.v1.schema.json").toString()
        );
        registry.add("codeatlas.python-service.base-url",
                () -> "http://127.0.0.1:" + pythonStubServer.getAddress().getPort());
    }

    @Autowired
    void captureDataSource(DataSource dataSource) {
        staticDataSource = dataSource;
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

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

    @Autowired
    private CodeAtlasProperties codeAtlasProperties;

    @Value("${spring.servlet.multipart.max-file-size}")
    private String multipartMaxFileSize;

    @Value("${spring.servlet.multipart.max-request-size}")
    private String multipartMaxRequestSize;

    @Test
    void healthAndSqliteSchemaInitializeProperly() throws Exception {
        mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("UP")))
                .andExpect(jsonPath("$.database", is("UP")))
                .andExpect(jsonPath("$.python_service", is("UP")));

        List<String> tables = jdbcTemplate.queryForList(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
                String.class
        );
        assertTrue(tables.containsAll(List.of("projects", "analysis_runs", "nodes", "edges", "metrics")));

        Integer fkEnabled = jdbcTemplate.queryForObject("PRAGMA foreign_keys;", Integer.class);
        assertEquals(1, fkEnabled);
    }

    @Test
    void uploadsJavaSampleMiniPersistsGraphSupportsFiltersPaginationNodeDetailsAndCascadeDelete()
            throws Exception {
        Path sampleRepo = Path.of("..").toAbsolutePath().normalize()
                .resolve("sample-repositories/java-sample-mini");
        byte[] zipBytes = zipDirectory(sampleRepo);

        MockMultipartFile upload = new MockMultipartFile(
                "file", "java-sample-mini.zip", "application/zip", zipBytes);

        MvcResult createResult = mockMvc.perform(multipart("/api/projects")
                        .file(upload)
                        .param("projectName", "Java Sample Mini"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name", is("Java Sample Mini")))
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andExpect(jsonPath("$.language_summary.java_files", is(5)))
                .andExpect(jsonPath("$.summary_counts.nodes", is(26)))
                .andExpect(jsonPath("$.summary_counts.edges", is(36)))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(createResult.getResponse().getContentAsString());
        String projectId = createdJson.get("project_id").asText();
        String runId = createdJson.get("run_id").asText();

        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());

        mockMvc.perform(get("/api/projects"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_items", greaterThanOrEqualTo(1)));

        mockMvc.perform(get("/api/projects").param("page", "214748364").param("size", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)));

        mockMvc.perform(get("/api/projects/{id}", projectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.project_id", is(projectId)))
                .andExpect(jsonPath("$.latest_run.run_id", is(runId)));

        mockMvc.perform(get("/api/projects/{id}/runs", projectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].status", is("COMPLETED")));

        mockMvc.perform(get("/api/projects/{id}/runs/{runId}", projectId, runId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.run_id", is(runId)));

        mockMvc.perform(get("/api/projects/{id}/graph", projectId)
                        .param("language", "java")
                        .param("nodeKind", "file")
                        .param("limit", "3")
                        .param("offset", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_matching_nodes", is(5)))
                .andExpect(jsonPath("$.truncated", is(true)))
                .andExpect(jsonPath("$.nodes", hasSize(3)));

        mockMvc.perform(get("/api/projects/{id}/graph", projectId)
                        .param("search", "OrderService")
                        .param("edgeKind", "calls"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_matching_nodes", greaterThanOrEqualTo(4)));

        String targetNodeId = "src/main/java/com/example/service/OrderService.java::OrderService";
        mockMvc.perform(get("/api/projects/{id}/nodes", projectId)
                        .param("nodeId", targetNodeId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.node.id", is(targetNodeId)))
                .andExpect(jsonPath("$.incoming_edges", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.outgoing_edges", hasSize(greaterThanOrEqualTo(3))));

        mockMvc.perform(delete("/api/projects/{id}", projectId))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/projects/{id}", projectId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error_code", is("NOT_FOUND")));

        assertEquals(0L, nodeRepository.countByRunId(runId));
        assertEquals(0L, edgeRepository.countByRunId(runId));
        assertTrue(runRepository.findById(runId).isEmpty());
    }

    @Test
    void partialMalformedJavaRepoPersistsValidFilesAndReportsDiagnostics() throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            addZipEntry(zos, "src/Good.java", "package demo; public class Good { public void ok() {} }");
            addZipEntry(zos, "src/Broken.java", "package demo; public class Broken { void bad( {");
        }
        MockMultipartFile upload = new MockMultipartFile(
                "file", "partial.zip", "application/zip", baos.toByteArray());

        mockMvc.perform(multipart("/api/projects").file(upload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andExpect(jsonPath("$.diagnostics.warnings", hasSize(greaterThanOrEqualTo(1))));

        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());
    }

    @Test
    void transactionRollsBackCompletelyWhenPersistenceFailsMidSave() {
        String projectId = "proj_rollback_test";
        String runId = "run_rollback_test";
        String now = Instant.now().toString();

        projectRepository.insert(new ProjectEntity(projectId, "Rollback Test", now, "{}", "RUNNING"));
        runRepository.insert(new AnalysisRunEntity(runId, projectId, now, null, "RUNNING", "1.0.0", null));

        GraphNode n1 = new GraphNode("project::rollback", "rollback", "project", "system", null, null, null);
        GraphNode dup = new GraphNode("project::rollback", "rollback", "project", "system", null, null, null);
        GraphEdge edge = new GraphEdge("project::rollback", "project::rollback", "contains", null, null, "static");
        GraphDocument badDoc = new GraphDocument(
                "1.0.0",
                projectId,
                new ProjectMetadata("Rollback Test", List.of("java"), "fixture", 0, null, null),
                List.of(n1, dup),
                List.of(edge)
        );

        assertThrows(RuntimeException.class, () ->
                persistenceService.saveGraphResult(projectId, runId, badDoc, List.of(), 0, 0));

        assertEquals(0L, nodeRepository.countByRunId(runId));
        assertEquals(0L, edgeRepository.countByRunId(runId));
        assertEquals("RUNNING", runRepository.findById(runId).orElseThrow().status());

        projectRepository.deleteById(projectId);
    }

    @Test
    void returnsMeaningfulApiErrorsForUnsafeZipAndMissingResources() throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            addZipEntry(zos, "../escape/Evil.java", "class Evil {}");
        }
        MockMultipartFile slipFile = new MockMultipartFile(
                "file", "evil.zip", "application/zip", baos.toByteArray());

        mockMvc.perform(multipart("/api/projects").file(slipFile))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("ZIP_SLIP_DETECTED")));

        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());

        mockMvc.perform(get("/api/projects/nonexistent_id/graph"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error_code", is("NOT_FOUND")));
    }

    @Test
    void enforces100MbUploadLimitsEndToEndViaMockMvc() throws Exception {
        assertEquals(100L, codeAtlasProperties.getUpload().getMaxUploadSizeMb());
        assertEquals(250L, codeAtlasProperties.getUpload().getMaxUncompressedSizeMb());
        assertEquals("100MB", multipartMaxFileSize);
        assertEquals("110MB", multipartMaxRequestSize);

        // 20 MB valid ZIP archive passes multipart + ZipSecurityValidator + full pipeline
        byte[] twentyMbAsset = new byte[20 * 1024 * 1024];
        for (int i = 0; i < twentyMbAsset.length; i++) {
            twentyMbAsset[i] = (byte) ((i * 29 + 7) & 0xFF);
        }
        java.util.zip.CRC32 crc = new java.util.zip.CRC32();
        crc.update(twentyMbAsset);

        ByteArrayOutputStream zipOut = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(zipOut)) {
            addZipEntry(zos, "src/App20Mb.java", "public class App20Mb { int ping() { return 1; } }");
            ZipEntry storedAsset = new ZipEntry("assets/blob20mb.bin");
            storedAsset.setMethod(ZipEntry.STORED);
            storedAsset.setSize(twentyMbAsset.length);
            storedAsset.setCompressedSize(twentyMbAsset.length);
            storedAsset.setCrc(crc.getValue());
            zos.putNextEntry(storedAsset);
            zos.write(twentyMbAsset);
            zos.closeEntry();
        }
        MockMultipartFile valid20Mb = new MockMultipartFile(
                "file", "repo-20mb.zip", "application/zip", zipOut.toByteArray());

        MvcResult upload20Mb = mockMvc.perform(multipart("/api/projects").file(valid20Mb))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andReturn();
        String projectId = objectMapper.readTree(upload20Mb.getResponse().getContentAsString())
                .get("project_id").asText();
        mockMvc.perform(delete("/api/projects/{id}", projectId)).andExpect(status().isNoContent());

        // 105 MB payload exceeds 100 MB cap and returns HTTP 413 UPLOAD_TOO_LARGE
        byte[] overLimit105Mb = new byte[105 * 1024 * 1024];
        MockMultipartFile oversized = new MockMultipartFile(
                "file", "repo-105mb.zip", "application/zip", overLimit105Mb);
        mockMvc.perform(multipart("/api/projects").file(oversized))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.error_code", is("UPLOAD_TOO_LARGE")))
                .andExpect(jsonPath("$.message", org.hamcrest.Matchers.containsString("100 MB")));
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
