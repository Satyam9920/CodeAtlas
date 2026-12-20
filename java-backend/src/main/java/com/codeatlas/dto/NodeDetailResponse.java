package com.codeatlas.dto;

import com.codeatlas.parser.java.model.GraphEdge;
import com.codeatlas.parser.java.model.GraphNode;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public record NodeDetailResponse(
        @JsonProperty("project_id") String projectId,
        @JsonProperty("run_id") String runId,
        @JsonProperty("node") GraphNode node,
        @JsonProperty("incoming_edges") List<GraphEdge> incomingEdges,
        @JsonProperty("outgoing_edges") List<GraphEdge> outgoingEdges
) {
}
