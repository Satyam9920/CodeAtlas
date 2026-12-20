package com.codeatlas.controller;

import com.codeatlas.dto.GraphQueryResponse;
import com.codeatlas.dto.NodeDetailResponse;
import com.codeatlas.exception.BadRequestException;
import com.codeatlas.service.GraphPersistenceService;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{id}")
public class GraphController {

    private final GraphPersistenceService persistenceService;

    public GraphController(GraphPersistenceService persistenceService) {
        this.persistenceService = persistenceService;
    }

    @GetMapping("/graph")
    public ResponseEntity<GraphQueryResponse> getGraph(
            @PathVariable("id") String id,
            @RequestParam(value = "runId", required = false) String runId,
            @RequestParam(value = "language", required = false) String language,
            @RequestParam(value = "granularity", required = false) String granularity,
            @RequestParam(value = "nodeKind", required = false) List<String> nodeKinds,
            @RequestParam(value = "edgeKind", required = false) List<String> edgeKinds,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "focusNodeId", required = false) String focusNodeId,
            @RequestParam(value = "depth", required = false) Integer depth,
            @RequestParam(value = "limit", required = false) Integer limit,
            @RequestParam(value = "offset", required = false) Integer offset
    ) {
        return ResponseEntity.ok(persistenceService.getGraph(
                id, runId, language, granularity, nodeKinds, edgeKinds, search, focusNodeId, depth, limit, offset));
    }

    @GetMapping("/nodes")
    public ResponseEntity<NodeDetailResponse> getNodeDetailsByQuery(
            @PathVariable("id") String id,
            @RequestParam("nodeId") String nodeId,
            @RequestParam(value = "runId", required = false) String runId
    ) {
        return ResponseEntity.ok(persistenceService.getNodeDetails(id, runId, nodeId));
    }

    @GetMapping("/nodes/{nodeId}")
    public ResponseEntity<NodeDetailResponse> getNodeDetailsByPath(
            @PathVariable("id") String id,
            @PathVariable("nodeId") String nodeId,
            @RequestParam(value = "runId", required = false) String runId
    ) {
        return ResponseEntity.ok(persistenceService.getNodeDetails(id, runId, nodeId));
    }

    @GetMapping("/metrics")
    public ResponseEntity<Map<String, Object>> getMetrics(
            @PathVariable("id") String id,
            @RequestParam(value = "runId", required = false) String runId,
            @RequestParam(value = "edgeKind", defaultValue = "depends_on") String edgeKind,
            @RequestParam(value = "sortBy", defaultValue = "in_degree") String sortBy,
            @RequestParam(value = "limit", defaultValue = "100") Integer limit
    ) {
        return ResponseEntity.ok(persistenceService.getMetrics(id, runId, edgeKind, sortBy, limit));
    }

    @GetMapping("/impact")
    public ResponseEntity<Map<String, Object>> getImpactByQuery(
            @PathVariable("id") String id,
            @RequestParam("nodeId") String nodeId,
            @RequestParam(value = "runId", required = false) String runId,
            @RequestParam(value = "maxHops", defaultValue = "3") Integer maxHops,
            @RequestParam(value = "edgeKinds", required = false) List<String> edgeKinds
    ) {
        return ResponseEntity.ok(persistenceService.getImpact(id, runId, nodeId, maxHops, edgeKinds));
    }

    @GetMapping("/impact/{nodeId}")
    public ResponseEntity<Map<String, Object>> getImpactByPath(
            @PathVariable("id") String id,
            @PathVariable("nodeId") String nodeId,
            @RequestParam(value = "runId", required = false) String runId,
            @RequestParam(value = "maxHops", defaultValue = "3") Integer maxHops,
            @RequestParam(value = "edgeKinds", required = false) List<String> edgeKinds
    ) {
        return ResponseEntity.ok(persistenceService.getImpact(id, runId, nodeId, maxHops, edgeKinds));
    }

    @GetMapping("/report")
    public ResponseEntity<?> exportReport(
            @PathVariable("id") String id,
            @RequestParam(value = "runId", required = false) String runId,
            @RequestParam(value = "format", defaultValue = "json") String format
    ) {
        String normalizedFormat = format == null ? "json" : format.trim().toLowerCase(Locale.ROOT);
        if ("json".equals(normalizedFormat)) {
            Map<String, Object> report = persistenceService.buildJsonReport(id, runId);
            HttpHeaders headers = new HttpHeaders();
            headers.setContentDisposition(ContentDisposition.attachment()
                    .filename("codeatlas-report-" + sanitizeFilenamePart(id) + ".json")
                    .build());
            return ResponseEntity.ok()
                    .headers(headers)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(report);
        }
        if ("csv".equals(normalizedFormat)) {
            String csv = persistenceService.buildCsvReport(id, runId);
            HttpHeaders headers = new HttpHeaders();
            headers.setContentDisposition(ContentDisposition.attachment()
                    .filename("codeatlas-report-" + sanitizeFilenamePart(id) + ".csv")
                    .build());
            return ResponseEntity.ok()
                    .headers(headers)
                    .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                    .body(csv);
        }
        throw new BadRequestException("INVALID_REPORT_FORMAT", "Unsupported report format '" + format + "'. Use json or csv.");
    }

    private static String sanitizeFilenamePart(String raw) {
        return raw.replaceAll("[^a-zA-Z0-9._-]", "_");
    }
}
