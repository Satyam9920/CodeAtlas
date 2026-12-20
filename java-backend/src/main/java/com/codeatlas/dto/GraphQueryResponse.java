package com.codeatlas.dto;

import com.codeatlas.parser.java.model.GraphEdge;
import com.codeatlas.parser.java.model.GraphNode;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Map;

public record GraphQueryResponse(
        @JsonProperty("project_id") String projectId,
        @JsonProperty("run_id") String runId,
        @JsonProperty("schema_version") String schemaVersion,
        @JsonProperty("filters_applied") Map<String, Object> filtersApplied,
        @JsonProperty("total_matching_nodes") long totalMatchingNodes,
        @JsonProperty("truncated") boolean truncated,
        @JsonProperty("nodes") List<GraphNode> nodes,
        @JsonProperty("edges") List<GraphEdge> edges
) {
}
