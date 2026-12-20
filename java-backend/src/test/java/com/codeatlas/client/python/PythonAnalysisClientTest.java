package com.codeatlas.client.python;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.codeatlas.client.python.PythonServiceDtos.PythonAnalyzeRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonAnalyzeResponse;
import com.codeatlas.client.python.PythonServiceDtos.PythonImpactRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonImpactResponse;
import com.codeatlas.client.python.PythonServiceDtos.PythonSourceFilePayload;
import com.codeatlas.config.CodeAtlasProperties;
import com.codeatlas.config.ProdSecurityConfig;
import com.codeatlas.exception.BadGatewayException;
import com.codeatlas.exception.ConflictException;
import com.codeatlas.exception.GatewayTimeoutException;
import com.codeatlas.exception.ResourceNotFoundException;
import com.codeatlas.exception.UnprocessableArchiveException;
import com.codeatlas.parser.java.model.GraphDocument;
import com.codeatlas.parser.java.model.GraphNode;
import com.codeatlas.parser.java.model.ProjectMetadata;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

class PythonAnalysisClientTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private HttpServer server;

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
            server = null;
        }
    }

    @Test
    void communicatesSuccessfullyForHealthAnalyzeAndImpact() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/health", exchange -> writeJson(exchange, 200,
                "{\"status\":\"UP\",\"service\":\"codeatlas-python-service\",\"version\":\"0.1.0\"}"));
        server.createContext("/internal/analyze", exchange -> writeJson(exchange, 200, """
                {
                  "schema_version": "1.0.0",
                  "project_id": "proj_1",
                  "run_id": "run_1",
                  "graph": {
                    "schema_version": "1.0.0",
                    "project_id": "proj_1",
                    "project_metadata": {"name": "Proj 1", "languages": ["python"]},
                    "nodes": [
                      {"id": "project::proj_1", "name": "proj_1", "kind": "project", "language": "system", "file_path": null, "start_line": null, "end_line": null},
                      {"id": "app.py", "name": "app.py", "kind": "file", "language": "python", "file_path": "app.py", "start_line": 1, "end_line": 3}
                    ],
                    "edges": []
                  },
                  "cycles": [],
                  "node_metrics": [],
                  "summary": {"total_nodes": 2, "total_edges": 0, "cycle_count": 0},
                  "diagnostics": {"warnings": [], "parsed_python_files": 1, "failed_python_files": 0},
                  "caveat": "Metrics indicate structural review candidates, not proof of poor design."
                }
                """));
        server.createContext("/internal/impact", exchange -> writeJson(exchange, 200, """
                {
                  "project_id": "proj_1",
                  "label": "POTENTIAL IMPACT SET",
                  "disclaimer": "Static estimate",
                  "target_node": {"id": "app.py", "name": "app.py", "kind": "file", "language": "python"},
                  "max_hops": 3,
                  "edge_kinds_traversed": ["depends_on"],
                  "total_impacted_nodes": 0,
                  "direct_impact_count": 0,
                  "indirect_impact_count": 0,
                  "potential_impact_set": []
                }
                """));
        server.start();

        PythonAnalysisClient client = newClient(server.getAddress().getPort(), 2000);
        assertEquals("UP", client.checkHealthStatus());

        PythonAnalyzeResponse analyzeResp = client.analyze(new PythonAnalyzeRequest(
                "1.0.0",
                "proj_1",
                "Proj 1",
                "run_1",
                List.of(new PythonSourceFilePayload("app.py", "x = 1\n")),
                null,
                "depends_on"
        ));
        assertNotNull(analyzeResp.graph());
        assertEquals(2, analyzeResp.graph().nodes().size());

        PythonImpactResponse impactResp = client.analyzeImpact(new PythonImpactRequest(
                analyzeResp.graph(), "app.py", 3, List.of("depends_on")));
        assertEquals(0, impactResp.totalImpactedNodes());
    }

    @Test
    void throwsBadGatewayWhenServiceUnavailableAndReturnsDownOnHealth() throws Exception {
        int unusedPort;
        try (ServerSocket socket = new ServerSocket(0)) {
            unusedPort = socket.getLocalPort();
        }
        PythonAnalysisClient client = newClient(unusedPort, 1000);

        assertEquals("DOWN", client.checkHealthStatus());

        BadGatewayException ex = assertThrows(BadGatewayException.class, () -> client.analyze(
                new PythonAnalyzeRequest("1.0.0", "proj_1", "Proj 1", "run_1", List.of(), null, "depends_on")));
        assertEquals("PYTHON_SERVICE_UNAVAILABLE", ex.getErrorCode());
    }

    @Test
    void throwsGatewayTimeoutWhenPythonServiceExceedsReadTimeout() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/internal/analyze", exchange -> {
            try {
                Thread.sleep(900);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            writeJson(exchange, 200, "{}");
        });
        server.start();

        PythonAnalysisClient client = newClient(server.getAddress().getPort(), 250);
        GatewayTimeoutException ex = assertThrows(GatewayTimeoutException.class, () -> client.analyze(
                new PythonAnalyzeRequest("1.0.0", "proj_1", "Proj 1", "run_1", List.of(), null, "depends_on")));
        assertEquals("PYTHON_SERVICE_TIMEOUT", ex.getErrorCode());
    }

    @Test
    void rejectsMalformedOrIncompleteJsonAndMapsUpstreamHttpErrors() throws Exception {
        AtomicInteger mode = new AtomicInteger(0);
        AtomicReference<String> detailBody = new AtomicReference<>("");
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/internal/analyze", exchange -> {
            switch (mode.get()) {
                case 0 -> writeJson(exchange, 200, "{not-valid-json");
                case 1 -> writeJson(exchange, 200, "{\"schema_version\":\"1.0.0\"}");
                case 2 -> writeJson(exchange, 422, "{\"detail\":\"All Python source files failed syntax parsing.\"}");
                case 3 -> writeJson(exchange, 409, "{\"detail\":\"Conflicting node definitions\"}");
                case 4 -> writeJson(exchange, 500, "{\"detail\":\"" + detailBody.get() + "\"}");
                default -> writeJson(exchange, 404, "{\"detail\":\"Node not found\"}");
            }
        });
        server.start();

        PythonAnalysisClient client = newClient(server.getAddress().getPort(), 2000);
        PythonAnalyzeRequest req = new PythonAnalyzeRequest(
                "1.0.0", "proj_1", "Proj 1", "run_1",
                List.of(new PythonSourceFilePayload("a.py", "x = 1\n")), null, "depends_on");

        mode.set(0);
        BadGatewayException malformed = assertThrows(BadGatewayException.class, () -> client.analyze(req));
        assertEquals("INVALID_PYTHON_RESPONSE", malformed.getErrorCode());

        mode.set(1);
        BadGatewayException incomplete = assertThrows(BadGatewayException.class, () -> client.analyze(req));
        assertEquals("INVALID_PYTHON_RESPONSE", incomplete.getErrorCode());

        mode.set(2);
        UnprocessableArchiveException unproc = assertThrows(UnprocessableArchiveException.class, () -> client.analyze(req));
        assertEquals("PYTHON_ANALYSIS_REJECTED", unproc.getErrorCode());

        mode.set(3);
        ConflictException conflict = assertThrows(ConflictException.class, () -> client.analyze(req));
        assertEquals("GRAPH_CONFLICT", conflict.getErrorCode());

        mode.set(4);
        detailBody.set("internal trace");
        BadGatewayException upstream500 = assertThrows(BadGatewayException.class, () -> client.analyze(req));
        assertEquals("PYTHON_SERVICE_ERROR", upstream500.getErrorCode());

        mode.set(5);
        assertThrows(ResourceNotFoundException.class, () -> client.analyze(req));
        assertTrue(true);
    }

    @Test
    void sendsInternalTokenHeaderOnlyWhenConfiguredAndOmitsWhenBlank() throws Exception {
        AtomicReference<String> observedHealthToken = new AtomicReference<>("UNSET");
        AtomicReference<String> observedAnalyzeToken = new AtomicReference<>("UNSET");
        AtomicReference<String> observedImpactToken = new AtomicReference<>("UNSET");

        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/health", exchange -> {
            observedHealthToken.set(exchange.getRequestHeaders().getFirst(PythonAnalysisClient.INTERNAL_TOKEN_HEADER));
            writeJson(exchange, 200, "{\"status\":\"UP\",\"service\":\"codeatlas-python-service\"}");
        });
        server.createContext("/internal/analyze", exchange -> {
            observedAnalyzeToken.set(exchange.getRequestHeaders().getFirst(PythonAnalysisClient.INTERNAL_TOKEN_HEADER));
            writeJson(exchange, 200, """
                    {
                      "schema_version": "1.0.0",
                      "project_id": "proj_auth",
                      "run_id": "run_auth",
                      "graph": {
                        "schema_version": "1.0.0",
                        "project_id": "proj_auth",
                        "project_metadata": {"name": "Auth Proj", "languages": ["python"]},
                        "nodes": [
                          {"id": "project::proj_auth", "name": "proj_auth", "kind": "project", "language": "system", "file_path": null, "start_line": null, "end_line": null}
                        ],
                        "edges": []
                      },
                      "cycles": [],
                      "node_metrics": [],
                      "summary": {"total_nodes": 1, "total_edges": 0, "cycle_count": 0},
                      "diagnostics": {"warnings": []},
                      "caveat": "Caveat"
                    }
                    """);
        });
        server.createContext("/internal/impact", exchange -> {
            observedImpactToken.set(exchange.getRequestHeaders().getFirst(PythonAnalysisClient.INTERNAL_TOKEN_HEADER));
            writeJson(exchange, 200, """
                    {
                      "project_id": "proj_auth",
                      "label": "POTENTIAL IMPACT SET",
                      "disclaimer": "Static estimate",
                      "target_node": {"id": "project::proj_auth", "name": "proj_auth", "kind": "project", "language": "system"},
                      "max_hops": 2,
                      "edge_kinds_traversed": ["depends_on"],
                      "total_impacted_nodes": 0,
                      "direct_impact_count": 0,
                      "indirect_impact_count": 0,
                      "potential_impact_set": []
                    }
                    """);
        });
        server.start();

        int port = server.getAddress().getPort();
        PythonAnalyzeRequest analyzeReq = new PythonAnalyzeRequest(
                "1.0.0", "proj_auth", "Auth Proj", "run_auth",
                List.of(new PythonSourceFilePayload("a.py", "x = 1\n")), null, "depends_on");

        // 1. Blank token -> X-Internal-Token omitted
        PythonAnalysisClient blankTokenClient = newClient(port, 2000, "");
        blankTokenClient.analyze(analyzeReq);
        assertNull(observedAnalyzeToken.get());

        // 2. Configured token -> X-Internal-Token included on /internal/* and omitted on /health
        PythonAnalysisClient authClient = newClient(port, 2000, "  shared-secret-token  ");
        assertEquals("UP", authClient.checkHealthStatus());
        assertNull(observedHealthToken.get());

        PythonAnalyzeResponse resp = authClient.analyze(analyzeReq);
        assertEquals("shared-secret-token", observedAnalyzeToken.get());

        authClient.analyzeImpact(new PythonImpactRequest(
                resp.graph(), "project::proj_auth", 2, List.of("depends_on")));
        assertEquals("shared-secret-token", observedImpactToken.get());
    }

    @Configuration
    @EnableConfigurationProperties(CodeAtlasProperties.class)
    static class PropertiesConfig {
    }

    @Test
    void enforcesLoopbackDefaultAndFailsProdStartupWhenInternalTokenMissing() {
        assertEquals("http://127.0.0.1:8001", new CodeAtlasProperties().getPythonService().getBaseUrl());

        ApplicationContextRunner runner = new ApplicationContextRunner()
                .withUserConfiguration(PropertiesConfig.class, ProdSecurityConfig.class);

        runner.withPropertyValues("spring.profiles.active=prod")
                .run(context -> {
                    assertTrue(context.getStartupFailure() != null,
                            "Expected prod startup to fail without INTERNAL_API_TOKEN");
                    assertTrue(context.getStartupFailure().getMessage().contains("INTERNAL_API_TOKEN")
                            || (context.getStartupFailure().getCause() != null
                                && context.getStartupFailure().getCause().getMessage().contains("INTERNAL_API_TOKEN")));
                });

        runner.withPropertyValues(
                        "spring.profiles.active=prod",
                        "codeatlas.python-service.internal-token=prod-secret-value")
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    assertNotNull(context.getBean(ProdSecurityConfig.class));
                });
    }

    private PythonAnalysisClient newClient(int port, int readTimeoutMs) {
        return newClient(port, readTimeoutMs, "");
    }

    private PythonAnalysisClient newClient(int port, int readTimeoutMs, String internalToken) {
        CodeAtlasProperties props = new CodeAtlasProperties();
        props.getPythonService().setBaseUrl("http://127.0.0.1:" + port);
        props.getPythonService().setConnectTimeoutMs(1000);
        props.getPythonService().setReadTimeoutMs(readTimeoutMs);
        props.getPythonService().setHealthTimeoutMs(readTimeoutMs);
        props.getPythonService().setInternalToken(internalToken);
        return new PythonAnalysisClient(props, objectMapper);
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
