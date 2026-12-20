package com.codeatlas.integration;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codeatlas.client.python.PythonServiceDtos.CycleRecord;
import com.codeatlas.client.python.PythonServiceDtos.NodeMetricRecord;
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
import com.codeatlas.repository.MetricRepository;
import com.codeatlas.repository.ProjectRepository;
import com.codeatlas.security.WorkspaceManager;
import com.codeatlas.service.GraphPersistenceService;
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
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import javax.sql.DataSource;
import org.apache.commons.compress.archivers.zip.UnixStat;
import org.apache.commons.compress.archivers.zip.ZipArchiveEntry;
import org.apache.commons.compress.archivers.zip.ZipArchiveOutputStream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class Phase4DVerificationIntegrationTest {

    private static Path testTempDir;
    private static DataSource staticDataSource;
    private static Process pythonProcess;
    private static int pythonPort;

    @BeforeAll
    static void startFastApiProcess() throws Exception {
        Path repoRoot = Path.of("..").toAbsolutePath().normalize();
        Path pythonServiceDir = repoRoot.resolve("python-service");
        Path venvPython = pythonServiceDir.resolve(".venv/Scripts/python.exe");
        if (!Files.isExecutable(venvPython)) {
            venvPython = pythonServiceDir.resolve(".venv/bin/python");
        }
        assumeTrue(Files.isExecutable(venvPython), "Python virtualenv is required for Phase 4D E2E verification");

        Path base = Path.of("target/test-tmp").toAbsolutePath().normalize();
        Files.createDirectories(base);
        testTempDir = Files.createTempDirectory(base, "codeatlas-4d-");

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
        pb.redirectErrorStream(true);
        pb.redirectOutput(testTempDir.resolve("uvicorn-4d.log").toFile());
        pythonProcess = pb.start();

        boolean ready = waitForHealth(pythonPort, 20_000L);
        if (!ready) {
            throw new IllegalStateException("FastAPI service did not start within 20s");
        }
    }

    @AfterAll
    static void stopFastApiAndCleanup() throws IOException {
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
        registry.add("codeatlas.db-path", () -> testTempDir.resolve("phase4d-codeatlas.db").toString());
        registry.add("codeatlas.temp-dir", () -> testTempDir.resolve("phase4d-workspaces").toString());
        registry.add(
                "codeatlas.schema-path",
                () -> Path.of("..").toAbsolutePath().normalize()
                        .resolve("shared/graph-schema/graph.v1.schema.json").toString()
        );
        registry.add("codeatlas.python-service.base-url", () -> "http://127.0.0.1:" + pythonPort);
        registry.add("codeatlas.upload.max-upload-size-mb", () -> "1");
        registry.add("codeatlas.upload.max-uncompressed-size-mb", () -> "2");
        registry.add("codeatlas.upload.max-compression-ratio", () -> "20");
        registry.add("codeatlas.upload.max-zip-entries", () -> "25");
        registry.add("codeatlas.upload.max-single-file-size-kb", () -> "128");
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
    private MetricRepository metricRepository;

    @Autowired
    private GraphPersistenceService persistenceService;

    @Autowired
    private CodeAtlasProperties properties;

    @Test
    void verifiesFixtureParityFilteringNeighborhoodImpactAndReportsAcrossAllThreeSampleRepos() throws Exception {
        Path repoRoot = Path.of("..").toAbsolutePath().normalize();
        Path samplesDir = repoRoot.resolve("sample-repositories");
        Path fixturesDir = repoRoot.resolve("shared/graph-schema/fixtures");

        verifySampleRepositoryAgainstFixtures(
                samplesDir.resolve("java-sample-mini"),
                fixturesDir.resolve("java-sample-mini.expected-graph.json"),
                fixturesDir.resolve("java-sample-mini.expected-analysis.json"),
                "java-sample-mini.zip"
        );
        verifySampleRepositoryAgainstFixtures(
                samplesDir.resolve("python-sample-mini"),
                fixturesDir.resolve("python-sample-mini.expected-graph.json"),
                fixturesDir.resolve("python-sample-mini.expected-analysis.json"),
                "python-sample-mini.zip"
        );
        String mixedProjectId = verifySampleRepositoryAgainstFixtures(
                samplesDir.resolve("mixed-polyglot-mini"),
                fixturesDir.resolve("mixed-polyglot-mini.expected-graph.json"),
                fixturesDir.resolve("mixed-polyglot-mini.expected-analysis.json"),
                "mixed-polyglot-mini.zip"
        );

        // Verify neighborhood focusNodeId + depth filtering without mutating stored graph
        String focusNode = "py-worker/worker/base_job.py";
        mockMvc.perform(get("/api/projects/{id}/graph", mixedProjectId)
                        .param("granularity", "file")
                        .param("edgeKind", "depends_on")
                        .param("focusNodeId", focusNode)
                        .param("depth", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.filters_applied.focusNodeId", is(focusNode)))
                .andExpect(jsonPath("$.filters_applied.depth", is(1)))
                .andExpect(jsonPath("$.total_matching_nodes", is(2)));

        // Stored full graph remains unmodified after filtered queries
        mockMvc.perform(get("/api/projects/{id}/graph", mixedProjectId).param("limit", "1000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_matching_nodes", is(32)));

        // Verify comma-separated nodeKind + dynamic edgeKind metrics + sortBy + path-param node lookup
        mockMvc.perform(get("/api/projects/{id}/graph", mixedProjectId)
                        .param("nodeKind", "class,interface")
                        .param("language", "java"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_matching_nodes", is(3)));

        mockMvc.perform(get("/api/projects/{id}/metrics", mixedProjectId)
                        .param("edgeKind", "imports")
                        .param("sortBy", "total_degree")
                        .param("limit", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.analysis_edge_kind", is("imports")))
                .andExpect(jsonPath("$.node_metrics", hasSize(3)));

        mockMvc.perform(get("/api/projects/{id}/nodes/{nodeId}", mixedProjectId, "project::" + mixedProjectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.node.kind", is("project")));

        mockMvc.perform(get("/api/projects/{id}/impact/{nodeId}", mixedProjectId, "project::" + mixedProjectId)
                        .param("maxHops", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total_impacted_nodes", is(0)));

        // Verify project pagination
        mockMvc.perform(get("/api/projects").param("page", "0").param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.total_items", greaterThanOrEqualTo(3)));
    }

    @Test
    void verifiesMetricsAndCyclesAcrossAllEdgeKindsAndZeroMatchEdgeCases() throws Exception {
        Path repoRoot = Path.of("..").toAbsolutePath().normalize();
        Path javaSample = repoRoot.resolve("sample-repositories/java-sample-mini");
        MockMultipartFile javaZip = new MockMultipartFile(
                "file", "java-metrics-edgekinds.zip", "application/zip", zipDirectory(javaSample));

        MvcResult uploadResult = mockMvc.perform(multipart("/api/projects")
                        .file(javaZip)
                        .param("projectName", "Java EdgeKind Metrics"))
                .andExpect(status().isCreated())
                .andReturn();
        String javaProjectId = objectMapper.readTree(uploadResult.getResponse().getContentAsString())
                .get("project_id").asText();

        assertMetricDegree(
                javaProjectId, "depends_on",
                "src/main/java/com/example/service/OrderService.java", "file", 2, 2, true);
        assertMetricDegree(
                javaProjectId, "imports",
                "src/main/java/com/example/service/OrderService.java", "file", 0, 2, false);
        assertMetricDegree(
                javaProjectId, "imports",
                "src/main/java/com/example/service/OrderService.java::OrderService", "class", 2, 0, false);
        assertMetricDegree(
                javaProjectId, "inherits",
                "src/main/java/com/example/service/OrderService.java::OrderService", "class", 0, 1, false);
        assertMetricDegree(
                javaProjectId, "inherits",
                "src/main/java/com/example/core/BaseEntity.java::BaseEntity", "class", 1, 0, false);
        assertMetricDegree(
                javaProjectId, "implements",
                "src/main/java/com/example/core/BaseEntity.java::BaseEntity", "class", 0, 1, false);
        assertMetricDegree(
                javaProjectId, "implements",
                "src/main/java/com/example/core/Identifiable.java::Identifiable", "interface", 1, 0, false);
        assertMetricDegree(
                javaProjectId, "calls",
                "src/main/java/com/example/service/OrderService.java::OrderService.createOrder(2)",
                "method", 1, 1, false);
        assertMetricDegree(
                javaProjectId, "calls",
                "src/main/java/com/example/billing/BillingService.java::BillingService.charge(2)",
                "method", 1, 1, false);

        // Synthetic repo with function calls cycle, Python repo zero-implements, and invalid 'contains' metrics rejection
        String cycleProjectId = "proj_edgekind_cycles_int1";
        String cycleRunId = "run_edgekind_cycles_int1";
        String now = Instant.now().toString();
        projectRepository.insert(new ProjectEntity(
                cycleProjectId, "Call Cycle Repo", now, "{\"java_files\":0,\"python_files\":1}", "RUNNING"));
        runRepository.insert(new AnalysisRunEntity(cycleRunId, cycleProjectId, now, null, "RUNNING", "1.0.0", null));
        GraphDocument cycleDoc = new GraphDocument(
                "1.0.0",
                cycleProjectId,
                new ProjectMetadata("Call Cycle Repo", List.of("python"), "zip", 1, null, null),
                List.of(
                        new GraphNode("project::" + cycleProjectId, cycleProjectId, "project", "system", null, null, null),
                        new GraphNode("mod.py", "mod.py", "file", "python", "mod.py", 1, 12),
                        new GraphNode("mod.py::fn_a", "fn_a", "function", "python", "mod.py", 1, 5),
                        new GraphNode("mod.py::fn_b", "fn_b", "function", "python", "mod.py", 7, 12)
                ),
                List.of(
                        new GraphEdge("project::" + cycleProjectId, "mod.py", "contains", "mod.py", 1, "static"),
                        new GraphEdge("mod.py::fn_a", "mod.py::fn_b", "calls", "mod.py", 3, "static"),
                        new GraphEdge("mod.py::fn_b", "mod.py::fn_a", "calls", "mod.py", 9, "static")
                )
        );
        persistenceService.saveAnalysisResult(
                cycleProjectId, cycleRunId, cycleDoc, List.of(),
                Map.of("total_nodes", 4, "total_edges", 3, "cycle_count", 0, "nodes_in_cycles", 0),
                List.of(),
                List.of(new NodeMetricRecord("mod.py", "mod.py", "file", "python", 0, 0, 0, 0, 0, List.of(), List.of(), false, null)),
                "Metrics indicate structural review candidates, not proof of poor design.",
                1, 0
        );

        MvcResult callsCycleRes = mockMvc.perform(get("/api/projects/{id}/metrics", cycleProjectId)
                        .param("edgeKind", "calls"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.cycle_count", is(1)))
                .andExpect(jsonPath("$.summary.nodes_in_cycles", is(2)))
                .andExpect(jsonPath("$.cycles", hasSize(1)))
                .andReturn();
        JsonNode callsCycleJson = objectMapper.readTree(callsCycleRes.getResponse().getContentAsString());
        assertEquals(2, callsCycleJson.get("node_metrics").size());
        callsCycleJson.get("node_metrics").forEach(m -> {
            assertEquals("function", m.get("kind").asText());
            assertEquals(1, m.get("in_degree").asInt());
            assertEquals(1, m.get("out_degree").asInt());
            assertTrue(m.get("in_cycle").asBoolean());
        });

        // Valid edgeKind with zero matching edges returns 200 and empty node_metrics/cycles cleanly
        mockMvc.perform(get("/api/projects/{id}/metrics", cycleProjectId)
                        .param("edgeKind", "implements"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.analysis_edge_kind", is("implements")))
                .andExpect(jsonPath("$.summary.cycle_count", is(0)))
                .andExpect(jsonPath("$.node_metrics", hasSize(0)));

        // Unsupported coupling edgeKind is rejected with 400 INVALID_EDGE_KIND
        mockMvc.perform(get("/api/projects/{id}/metrics", cycleProjectId)
                        .param("edgeKind", "contains"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("INVALID_EDGE_KIND")));

        // Module imports + class inheritance cycles evaluate against the intended entity types
        String polyCycleProjectId = "proj_module_inherits_int1";
        String polyCycleRunId = "run_module_inherits_int1";
        projectRepository.insert(new ProjectEntity(
                polyCycleProjectId, "Module & Inherits Repo", now, "{\"java_files\":2,\"python_files\":2}", "RUNNING"));
        runRepository.insert(new AnalysisRunEntity(
                polyCycleRunId, polyCycleProjectId, now, null, "RUNNING", "1.0.0", null));
        GraphDocument polyCycleDoc = new GraphDocument(
                "1.0.0",
                polyCycleProjectId,
                new ProjectMetadata("Module & Inherits Repo", List.of("java", "python"), "zip", 4, null, null),
                List.of(
                        new GraphNode("project::" + polyCycleProjectId, polyCycleProjectId, "project", "system", null, null, null),
                        new GraphNode("a.py", "a.py", "file", "python", "a.py", 1, 3),
                        new GraphNode("python::mod::b", "b", "module", "python", "b.py", 1, 3),
                        new GraphNode("A.java::ClassA", "ClassA", "class", "java", "A.java", 1, 5),
                        new GraphNode("B.java::ClassB", "ClassB", "class", "java", "B.java", 1, 5)
                ),
                List.of(
                        new GraphEdge("a.py", "python::mod::b", "imports", "a.py", 1, "static"),
                        new GraphEdge("A.java::ClassA", "B.java::ClassB", "inherits", "A.java", 1, "static"),
                        new GraphEdge("B.java::ClassB", "A.java::ClassA", "inherits", "B.java", 1, "static")
                )
        );
        persistenceService.saveAnalysisResult(
                polyCycleProjectId, polyCycleRunId, polyCycleDoc, List.of(),
                Map.of("total_nodes", 5, "total_edges", 3, "cycle_count", 0, "nodes_in_cycles", 0),
                List.of(), List.of(),
                "Metrics indicate structural review candidates, not proof of poor design.",
                4, 0
        );
        assertMetricDegree(polyCycleProjectId, "imports", "python::mod::b", "module", 1, 0, false);
        assertMetricDegree(polyCycleProjectId, "inherits", "A.java::ClassA", "class", 1, 1, true);
        mockMvc.perform(get("/api/projects/{id}/metrics", polyCycleProjectId).param("edgeKind", "calls"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.cycle_count", is(0)))
                .andExpect(jsonPath("$.node_metrics", hasSize(0)));

        // Empty-of-entities project returns 200 OK with zero nodes/cycles across all dependency edgeKinds
        String emptyProjectId = "proj_empty_entities_int1";
        String emptyRunId = "run_empty_entities_int1";
        projectRepository.insert(new ProjectEntity(
                emptyProjectId, "Empty Entities Repo", now, "{\"java_files\":0,\"python_files\":0}", "RUNNING"));
        runRepository.insert(new AnalysisRunEntity(
                emptyRunId, emptyProjectId, now, null, "RUNNING", "1.0.0", null));
        GraphDocument emptyDoc = new GraphDocument(
                "1.0.0",
                emptyProjectId,
                new ProjectMetadata("Empty Entities Repo", List.of("python"), "zip", 0, null, null),
                List.of(new GraphNode("project::" + emptyProjectId, emptyProjectId, "project", "system", null, null, null)),
                List.of()
        );
        persistenceService.saveAnalysisResult(
                emptyProjectId, emptyRunId, emptyDoc, List.of(),
                Map.of("total_nodes", 1, "total_edges", 0, "cycle_count", 0, "nodes_in_cycles", 0),
                List.of(), List.of(),
                "Metrics indicate structural review candidates, not proof of poor design.",
                0, 0
        );
        for (String kind : List.of("depends_on", "imports", "inherits", "implements", "calls")) {
            mockMvc.perform(get("/api/projects/{id}/metrics", emptyProjectId).param("edgeKind", kind))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.analysis_edge_kind", is(kind)))
                    .andExpect(jsonPath("$.summary.cycle_count", is(0)))
                    .andExpect(jsonPath("$.cycles", hasSize(0)))
                    .andExpect(jsonPath("$.node_metrics", hasSize(0)));
        }
    }

    @Test
    void uploadsJava17RepoWithEnumRecordAnnotationAndStaticImportsAndVerifiesSchemaAndDependsOn()
            throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            addZipEntry(zos, "src/main/java/com/acc1/Audited.java",
                    "package com.acc1;\npublic @interface Audited { String value() default \"ok\"; }\n");
            addZipEntry(zos, "src/main/java/com/acc1/Contract.java",
                    "package com.acc1;\npublic interface Contract { String tag(); }\n");
            addZipEntry(zos, "src/main/java/com/acc1/Mode.java",
                    "package com.acc1;\npublic enum Mode implements Contract { FAST; public String tag() { return name(); } }\n");
            addZipEntry(zos, "src/main/java/com/acc1/ItemRecord.java",
                    "package com.acc1;\npublic record ItemRecord(String id, Mode mode) implements Contract {\n"
                            + "    public static ItemRecord of(String id) { return new ItemRecord(id, Mode.FAST); }\n"
                            + "    public String tag() { return id; }\n"
                            + "}\n");
            addZipEntry(zos, "src/main/java/com/app/MainRunner.java",
                    "package com.app;\nimport com.acc1.Audited;\nimport com.acc1.Mode;\nimport static com.acc1.ItemRecord.of;\n"
                            + "@Audited(\"main\")\npublic class MainRunner {\n"
                            + "    public String run() { return of(\"1\").mode().tag() + Mode.FAST.tag(); }\n"
                            + "}\n");
        }

        MockMultipartFile upload = new MockMultipartFile(
                "file", "java17-acc1.zip", "application/zip", baos.toByteArray());
        MvcResult created = mockMvc.perform(multipart("/api/projects")
                        .file(upload)
                        .param("projectName", "Java17 ACC1 Integration"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andExpect(jsonPath("$.language_summary.java_files", is(5)))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(created.getResponse().getContentAsString());
        String projectId = createdJson.get("project_id").asText();

        // Zero EXTERNAL_IMPORT warnings (Audited, Mode, and ItemRecord.of resolved cleanly)
        createdJson.path("diagnostics").path("warnings").forEach(w ->
                assertTrue(!"EXTERNAL_IMPORT".equals(w.path("category").asText()),
                        "Unexpected EXTERNAL_IMPORT warning: " + w));

        // Derived file-level depends_on edges cover MainRunner.java -> Audited/Mode/ItemRecord
        MvcResult depGraph = mockMvc.perform(get("/api/projects/{id}/graph", projectId)
                        .param("granularity", "file")
                        .param("edgeKind", "depends_on"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode depJson = objectMapper.readTree(depGraph.getResponse().getContentAsString());
        Set<String> dependsTargets = new HashSet<>();
        depJson.get("edges").forEach(e -> {
            if ("src/main/java/com/app/MainRunner.java".equals(e.get("source").asText())) {
                dependsTargets.add(e.get("target").asText());
            }
        });
        assertTrue(dependsTargets.contains("src/main/java/com/acc1/Audited.java"));
        assertTrue(dependsTargets.contains("src/main/java/com/acc1/Mode.java"));
        assertTrue(dependsTargets.contains("src/main/java/com/acc1/ItemRecord.java"));

        // Enum & record implements metrics work cleanly end-to-end
        mockMvc.perform(get("/api/projects/{id}/metrics", projectId)
                        .param("edgeKind", "implements"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.node_metrics[?(@.name=='Contract')].in_degree").value(org.hamcrest.Matchers.contains(2)));
    }

    @Test
    void uploadsPythonPep420NamespaceZipAndVerifiesDependsOnCyclesMetricsAndZeroFalseWarnings()
            throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            addZipEntry(zos, "src/services/billing/invoice.py",
                    "from services.tax import calculator\n"
                            + "def compute_total(amount: int) -> int:\n"
                            + "    return amount + calculator.tax_for(amount)\n");
            addZipEntry(zos, "src/services/tax/calculator.py",
                    "from ..billing.invoice import compute_total\n"
                            + "def tax_for(amount: int) -> int:\n"
                            + "    return 0 if amount <= 0 else compute_total(0)\n");
            addZipEntry(zos, "src/services/api/handler.py",
                    "import services.billing.invoice\n"
                            + "def handle() -> int:\n"
                            + "    return services.billing.invoice.compute_total(50)\n");
        }

        MockMultipartFile upload = new MockMultipartFile(
                "file", "pep420-sample.zip", "application/zip", baos.toByteArray());
        MvcResult created = mockMvc.perform(multipart("/api/projects")
                        .file(upload)
                        .param("projectName", "Python PEP 420 Namespace"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andExpect(jsonPath("$.language_summary.python_files", is(3)))
                .andExpect(jsonPath("$.summary_counts.cycles", is(1)))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(created.getResponse().getContentAsString());
        String projectId = createdJson.get("project_id").asText();

        createdJson.path("diagnostics").path("warnings").forEach(w ->
                assertTrue(!"EXTERNAL_IMPORT".equals(w.path("category").asText()),
                        "Unexpected EXTERNAL_IMPORT warning: " + w));

        // Verify derived depends_on edges & file-level coupling metrics
        mockMvc.perform(get("/api/projects/{id}/metrics", projectId)
                        .param("edgeKind", "depends_on"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.cycle_count", is(1)))
                .andExpect(jsonPath("$.node_metrics[?(@.node_id=='src/services/billing/invoice.py')].in_degree")
                        .value(org.hamcrest.Matchers.contains(2)))
                .andExpect(jsonPath("$.node_metrics[?(@.node_id=='src/services/billing/invoice.py')].out_degree")
                        .value(org.hamcrest.Matchers.contains(1)));
    }

    private void assertMetricDegree(
            String projectId,
            String edgeKind,
            String expectedNodeId,
            String expectedKind,
            int expectedInDegree,
            int expectedOutDegree,
            boolean expectedInCycle
    ) throws Exception {
        MvcResult res = mockMvc.perform(get("/api/projects/{id}/metrics", projectId)
                        .param("edgeKind", edgeKind)
                        .param("limit", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.analysis_edge_kind", is(edgeKind)))
                .andReturn();
        JsonNode root = objectMapper.readTree(res.getResponse().getContentAsString());
        JsonNode matched = null;
        for (JsonNode row : root.get("node_metrics")) {
            if (expectedNodeId.equals(row.get("node_id").asText())) {
                matched = row;
                break;
            }
        }
        assertTrue(matched != null, "Expected metric row for " + expectedNodeId + " under edgeKind=" + edgeKind);
        assertEquals(expectedKind, matched.get("kind").asText());
        assertEquals(expectedInDegree, matched.get("in_degree").asInt());
        assertEquals(expectedOutDegree, matched.get("out_degree").asInt());
        assertEquals(expectedInCycle, matched.get("in_cycle").asBoolean());
    }

    @Test
    void verifiesMultiRunHistoryPreviousRunPreservationAndCascadeDelete() throws Exception {
        String projectId = "proj_multirun_4d";
        String run1 = "run_multirun_1";
        String run2 = "run_multirun_2";
        String run3Failed = "run_multirun_3_failed";
        String t1 = "2026-11-30T01:00:00Z";
        String t2 = "2026-11-30T01:05:00Z";
        String t3 = "2026-11-30T01:10:00Z";

        projectRepository.insert(new ProjectEntity(
                projectId, "MultiRun Project", t1, "{\"java_files\":0,\"python_files\":1}", "RUNNING"));

        // Run 1 (COMPLETED)
        runRepository.insert(new AnalysisRunEntity(run1, projectId, t1, null, "RUNNING", "1.0.0", null));
        GraphDocument doc1 = new GraphDocument(
                "1.0.0",
                projectId,
                new ProjectMetadata("MultiRun Project", List.of("python"), "zip", 1, null, null),
                List.of(
                        new GraphNode("project::" + projectId, projectId, "project", "system", null, null, null),
                        new GraphNode("v1.py", "v1.py", "file", "python", "v1.py", 1, 5)
                ),
                List.of(new GraphEdge("project::" + projectId, "v1.py", "contains", "v1.py", 1, "static"))
        );
        persistenceService.saveAnalysisResult(
                projectId, run1, doc1, List.of(),
                Map.of("total_nodes", 2, "total_edges", 1, "cycle_count", 0, "nodes_in_cycles", 0),
                List.of(),
                List.of(new NodeMetricRecord("v1.py", "v1.py", "file", "python", 0, 0, 0, 0, 0, List.of(), List.of(), false, null)),
                "Metrics indicate structural review candidates, not proof of poor design.",
                1, 0
        );

        // Run 2 (COMPLETED)
        runRepository.insert(new AnalysisRunEntity(run2, projectId, t2, null, "RUNNING", "1.0.0", null));
        GraphDocument doc2 = new GraphDocument(
                "1.0.0",
                projectId,
                new ProjectMetadata("MultiRun Project", List.of("python"), "zip", 2, null, null),
                List.of(
                        new GraphNode("project::" + projectId, projectId, "project", "system", null, null, null),
                        new GraphNode("v1.py", "v1.py", "file", "python", "v1.py", 1, 5),
                        new GraphNode("v2.py", "v2.py", "file", "python", "v2.py", 1, 5)
                ),
                List.of(new GraphEdge("v2.py", "v1.py", "depends_on", "v2.py", 1, "static", List.of("imports")))
        );
        persistenceService.saveAnalysisResult(
                projectId, run2, doc2, List.of(),
                Map.of("total_nodes", 3, "total_edges", 1, "cycle_count", 0, "nodes_in_cycles", 0),
                List.of(new CycleRecord("scc_test", "depends_on", List.of("v1.py", "v2.py"), List.of("v1.py", "v2.py", "v1.py"), false)),
                List.of(new NodeMetricRecord("v1.py", "v1.py", "file", "python", 1, 0, 1, 0, 1, List.of(), List.of("v2.py"), false, null)),
                "Metrics indicate structural review candidates, not proof of poor design.",
                2, 0
        );

        // Run 3 (FAILED) — must NOT corrupt Run 1 or Run 2
        runRepository.insert(new AnalysisRunEntity(run3Failed, projectId, t3, t3, "FAILED", "1.0.0", "Simulated failure"));

        mockMvc.perform(get("/api/projects/{id}/runs", projectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].run_id", is(run3Failed)))
                .andExpect(jsonPath("$[0].status", is("FAILED")))
                .andExpect(jsonPath("$[1].run_id", is(run2)))
                .andExpect(jsonPath("$[2].run_id", is(run1)));

        // Default /graph and /metrics fall back to Run 2 (latest COMPLETED), ignoring Run 3 (FAILED)
        mockMvc.perform(get("/api/projects/{id}/graph", projectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.run_id", is(run2)))
                .andExpect(jsonPath("$.total_matching_nodes", is(3)));

        mockMvc.perform(get("/api/projects/{id}/metrics", projectId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.run_id", is(run2)))
                .andExpect(jsonPath("$.cycles", hasSize(1)));

        // Explicit runId retrieves Run 1 snapshot
        mockMvc.perform(get("/api/projects/{id}/graph", projectId).param("runId", run1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.run_id", is(run1)))
                .andExpect(jsonPath("$.total_matching_nodes", is(2)));

        // Explicit failed runId cannot serve metrics
        mockMvc.perform(get("/api/projects/{id}/metrics", projectId).param("runId", run3Failed))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("ANALYSIS_NOT_COMPLETED")));

        // Delete project cascades across all runs, nodes, edges, and metrics
        mockMvc.perform(delete("/api/projects/{id}", projectId))
                .andExpect(status().isNoContent());

        assertEquals(0L, nodeRepository.countByRunId(run1));
        assertEquals(0L, nodeRepository.countByRunId(run2));
        assertEquals(0L, edgeRepository.countByRunId(run2));
        assertEquals(0, metricRepository.findByRunId(run2).size());
        assertTrue(runRepository.findByProjectId(projectId).isEmpty());
    }

    @Test
    void verifiesSecurityRejectionsStaticOnlyExecutionValidationAndCorsThroughHttpApi() throws Exception {
        // 1. CORS preflight for React/Vite frontend
        mockMvc.perform(options("/api/projects")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));

        // 2. Non-code execution check: malicious top-level code in .py + build files must be parsed as static text only
        Path markerFile = testTempDir.resolve("pwned.marker");
        String maliciousPy = "import os\nopen(r'" + markerFile.toString().replace("\\", "\\\\") + "', 'w').write('PWN')\n";
        ByteArrayOutputStream safeBaos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(safeBaos)) {
            addZipEntry(zos, "evil_script.py", maliciousPy);
            addZipEntry(zos, "setup.py", "raise RuntimeError('must not execute')\n");
            addZipEntry(zos, "pom.xml", "<project>invalid-or-exec</project>");
        }
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "untrusted.zip", "application/zip", safeBaos.toByteArray())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")));
        assertTrue(Files.notExists(markerFile), "Uploaded Python code must never execute");

        // 3. Invalid ZIP, wrong extension, missing part, wrong media type -> clean 4xx
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "bad.txt", "text/plain", "hello".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("INVALID_EXTENSION")));

        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "bad.zip", "application/zip", "NOT_A_ZIP".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("MALFORMED_ZIP")));

        mockMvc.perform(multipart("/api/projects"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("MISSING_UPLOAD_PART")));

        mockMvc.perform(post("/api/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"projectName\":\"x\"}"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.error_code", is("UNSUPPORTED_MEDIA_TYPE")));

        // 4. Zip Slip, symlink, invalid UTF-8, duplicate path -> 400
        ByteArrayOutputStream slipBaos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(slipBaos)) {
            addZipEntry(zos, "../outside.py", "x = 1\n");
        }
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "slip.zip", "application/zip", slipBaos.toByteArray())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("ZIP_SLIP_DETECTED")));

        ByteArrayOutputStream symBaos = new ByteArrayOutputStream();
        try (ZipArchiveOutputStream zos = new ZipArchiveOutputStream(symBaos)) {
            ZipArchiveEntry link = new ZipArchiveEntry("app/link.py");
            link.setUnixMode(UnixStat.LINK_FLAG | 0777);
            zos.putArchiveEntry(link);
            zos.write("/etc/passwd".getBytes(StandardCharsets.UTF_8));
            zos.closeArchiveEntry();
        }
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "sym.zip", "application/zip", symBaos.toByteArray())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("UNSAFE_SYMLINK")));

        ByteArrayOutputStream utf8Baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(utf8Baos)) {
            zos.putNextEntry(new ZipEntry("bad_utf8.py"));
            zos.write(new byte[]{(byte) 0xFF, (byte) 0xFE, (byte) 0xFD});
            zos.closeEntry();
        }
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "badutf8.zip", "application/zip", utf8Baos.toByteArray())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("INVALID_TEXT_ENCODING")));

        // 5. Zip bomb compression ratio & excessive entries -> 413
        ByteArrayOutputStream bombBaos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(bombBaos)) {
            addZipEntry(zos, "big.py", "A".repeat(120 * 1024));
        }
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "bomb.zip", "application/zip", bombBaos.toByteArray())))
                .andExpect(status().isPayloadTooLarge());

        ByteArrayOutputStream manyBaos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(manyBaos)) {
            for (int i = 0; i < 30; i++) {
                addZipEntry(zos, "f" + i + ".py", "x = 1\n");
            }
        }
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "many.zip", "application/zip", manyBaos.toByteArray())))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.error_code", is("TOO_MANY_ZIP_ENTRIES")));

        // 6. All-malformed Java (422) and all-malformed Python (422)
        ByteArrayOutputStream badJavaBaos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(badJavaBaos)) {
            addZipEntry(zos, "Broken.java", "class Broken { void bad( {");
        }
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "badjava.zip", "application/zip", badJavaBaos.toByteArray())))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error_code", is("ALL_JAVA_FILES_MALFORMED")));

        ByteArrayOutputStream badPyBaos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(badPyBaos)) {
            addZipEntry(zos, "broken.py", "def bad(:\n    pass\n");
        }
        mockMvc.perform(multipart("/api/projects")
                        .file(new MockMultipartFile("file", "badpy.zip", "application/zip", badPyBaos.toByteArray())))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error_code", is("PYTHON_ANALYSIS_REJECTED")));

        // 7. Invalid query parameters & missing resources -> clean 400 / 404 (never 500)
        String anyCompletedId = projectRepository.findAll(10, 0).stream()
                .filter(p -> "COMPLETED".equals(p.status()))
                .findFirst()
                .orElseThrow()
                .id();

        mockMvc.perform(get("/api/projects/{id}/graph", anyCompletedId).param("limit", "not_a_number"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("INVALID_PARAMETER")));

        mockMvc.perform(get("/api/projects/{id}/graph", anyCompletedId).param("language", "rust"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("INVALID_LANGUAGE")));

        mockMvc.perform(get("/api/projects/{id}/graph", anyCompletedId).param("focusNodeId", "missing.py"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error_code", is("NOT_FOUND")));

        mockMvc.perform(get("/api/projects/{id}/impact", anyCompletedId))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("MISSING_PARAMETER")));

        mockMvc.perform(get("/api/projects/{id}/impact", anyCompletedId).param("nodeId", "missing.py"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error_code", is("NOT_FOUND")));

        mockMvc.perform(get("/api/projects/{id}/metrics", anyCompletedId).param("sortBy", "invalid_col"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("INVALID_SORT_BY")));

        mockMvc.perform(get("/api/projects/{id}/report", anyCompletedId).param("format", "xml"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error_code", is("INVALID_REPORT_FORMAT")));

        // Temp workspaces must always be completely empty
        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());
        assertEquals(1L, properties.getUpload().getMaxUploadSizeMb());
    }

    private String verifySampleRepositoryAgainstFixtures(
            Path repoDir,
            Path expectedGraphPath,
            Path expectedAnalysisPath,
            String zipFilename
    ) throws Exception {
        byte[] zipBytes = zipDirectory(repoDir);
        MockMultipartFile upload = new MockMultipartFile("file", zipFilename, "application/zip", zipBytes);

        MvcResult uploadRes = mockMvc.perform(multipart("/api/projects").file(upload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andReturn();
        String projectId = objectMapper.readTree(uploadRes.getResponse().getContentAsString())
                .get("project_id").asText();

        // Compare full persisted graph against expected-graph.json (remapping project::<id> root)
        MvcResult graphRes = mockMvc.perform(get("/api/projects/{id}/graph", projectId).param("limit", "1500"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode actualGraph = objectMapper.readTree(graphRes.getResponse().getContentAsString());
        JsonNode expectedGraph = objectMapper.readTree(Files.readString(expectedGraphPath));

        String actualProjRoot = "project::" + projectId;
        String expectedProjRoot = "project::" + expectedGraph.get("project_id").asText();

        Set<String> actualNodes = new HashSet<>();
        for (JsonNode n : actualGraph.get("nodes")) {
            String id = n.get("id").asText().equals(actualProjRoot) ? expectedProjRoot : n.get("id").asText();
            String name = n.get("id").asText().equals(actualProjRoot)
                    ? expectedGraph.get("project_id").asText()
                    : n.get("name").asText();
            actualNodes.add(id + "|" + name + "|" + n.get("kind").asText() + "|" + n.get("language").asText()
                    + "|" + n.get("file_path").asText("null") + "|" + n.get("start_line").asText("null")
                    + "|" + n.get("end_line").asText("null"));
        }
        Set<String> expectedNodes = new HashSet<>();
        for (JsonNode n : expectedGraph.get("nodes")) {
            expectedNodes.add(n.get("id").asText() + "|" + n.get("name").asText() + "|" + n.get("kind").asText()
                    + "|" + n.get("language").asText() + "|" + n.get("file_path").asText("null")
                    + "|" + n.get("start_line").asText("null") + "|" + n.get("end_line").asText("null"));
        }
        assertEquals(expectedNodes, actualNodes, "Persisted nodes must match fixture " + expectedGraphPath.getFileName());

        Set<String> actualEdges = new HashSet<>();
        for (JsonNode e : actualGraph.get("edges")) {
            String src = e.get("source").asText().equals(actualProjRoot) ? expectedProjRoot : e.get("source").asText();
            String tgt = e.get("target").asText().equals(actualProjRoot) ? expectedProjRoot : e.get("target").asText();
            actualEdges.add(src + "->" + tgt + "|" + e.get("kind").asText() + "|"
                    + e.get("evidence_file").asText("null") + "|" + e.get("evidence_line").asText("null"));
        }
        Set<String> expectedEdges = new HashSet<>();
        for (JsonNode e : expectedGraph.get("edges")) {
            expectedEdges.add(e.get("source").asText() + "->" + e.get("target").asText() + "|" + e.get("kind").asText()
                    + "|" + e.get("evidence_file").asText("null") + "|" + e.get("evidence_line").asText("null"));
        }
        assertEquals(expectedEdges, actualEdges, "Persisted edges must match fixture " + expectedGraphPath.getFileName());

        // Compare metrics & cycles against expected-analysis.json
        JsonNode expectedAnalysis = objectMapper.readTree(Files.readString(expectedAnalysisPath));
        MvcResult metricsRes = mockMvc.perform(get("/api/projects/{id}/metrics", projectId))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode actualMetrics = objectMapper.readTree(metricsRes.getResponse().getContentAsString());

        Set<Set<String>> actualCycleSets = new HashSet<>();
        for (JsonNode c : actualMetrics.get("cycles")) {
            Set<String> members = new HashSet<>();
            c.get("members").forEach(m -> members.add(m.asText()));
            actualCycleSets.add(members);
        }
        Set<Set<String>> expectedCycleSets = new HashSet<>();
        for (JsonNode c : expectedAnalysis.get("expected_cycles")) {
            Set<String> members = new HashSet<>();
            c.get("members").forEach(m -> members.add(m.asText()));
            expectedCycleSets.add(members);
        }
        assertEquals(expectedCycleSets, actualCycleSets, "Detected cycles must match fixture");

        Map<String, JsonNode> actualNodeMetricsById = new HashMap<>();
        actualMetrics.get("node_metrics").forEach(m -> actualNodeMetricsById.put(m.get("node_id").asText(), m));
        expectedAnalysis.get("expected_file_metrics").fields().forEachRemaining(entry -> {
            JsonNode actual = actualNodeMetricsById.get(entry.getKey());
            JsonNode exp = entry.getValue();
            assertEquals(exp.get("in_degree").asInt(), actual.get("in_degree").asInt());
            assertEquals(exp.get("out_degree").asInt(), actual.get("out_degree").asInt());
            assertEquals(exp.get("in_cycle").asBoolean(), actual.get("in_cycle").asBoolean());
        });

        // Compare change-impact sets against expected-analysis.json
        for (JsonNode impactCase : expectedAnalysis.get("expected_change_impact_sets")) {
            MvcResult impactRes = mockMvc.perform(get("/api/projects/{id}/impact", projectId)
                            .param("nodeId", impactCase.get("target_node_id").asText())
                            .param("maxHops", impactCase.get("max_hops").asText())
                            .param("edgeKinds", impactCase.get("edge_kind").asText()))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode actualImpact = objectMapper.readTree(impactRes.getResponse().getContentAsString());

            Map<String, Integer> actualHopMap = new HashMap<>();
            actualImpact.get("impacted_nodes").forEach(item ->
                    actualHopMap.put(item.get("node_id").asText(), item.get("hop_distance").asInt()));

            Map<String, Integer> expectedHopMap = new HashMap<>();
            impactCase.get("potential_impact_set").forEach(item ->
                    expectedHopMap.put(item.get("node_id").asText(), item.get("hop_distance").asInt()));

            assertEquals(expectedHopMap, actualHopMap, "Change-impact set must match fixture");
        }

        // Verify JSON & CSV reports contain real persisted data
        mockMvc.perform(get("/api/projects/{id}/report", projectId).param("format", "json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.project_id", is(projectId)))
                .andExpect(jsonPath("$.nodes", hasSize(expectedGraph.get("nodes").size())))
                .andExpect(jsonPath("$.edges", hasSize(expectedGraph.get("edges").size())));

        mockMvc.perform(get("/api/projects/{id}/report", projectId).param("format", "csv"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("NODE_METRIC")))
                .andExpect(content().string(containsString("EDGE")));

        return projectId;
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
