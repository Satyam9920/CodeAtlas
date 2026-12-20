package com.codeatlas.controller;

import com.codeatlas.client.python.PythonAnalysisClient;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.sql.DataSource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

    private final DataSource dataSource;
    private final PythonAnalysisClient pythonAnalysisClient;

    public HealthController(DataSource dataSource, PythonAnalysisClient pythonAnalysisClient) {
        this.dataSource = dataSource;
        this.pythonAnalysisClient = pythonAnalysisClient;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        String dbStatus = "DOWN";
        try (var conn = dataSource.getConnection(); var stmt = conn.createStatement()) {
            stmt.execute("SELECT 1");
            dbStatus = "UP";
        } catch (Exception ignored) {
            dbStatus = "DOWN";
        }

        String pythonStatus = pythonAnalysisClient.checkHealthStatus();
        String overallStatus = ("UP".equals(dbStatus) && "UP".equals(pythonStatus)) ? "UP" : "DEGRADED";

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", overallStatus);
        body.put("service", "codeatlas-java-backend");
        body.put("database", dbStatus);
        body.put("python_service", pythonStatus);
        body.put("timestamp", Instant.now().toString());
        return ResponseEntity.ok(body);
    }
}
