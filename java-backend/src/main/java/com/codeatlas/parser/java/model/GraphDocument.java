package com.codeatlas.parser.java.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * Top-level graph payload matching shared/graph-schema/graph.v1.schema.json.
 */
public record GraphDocument(
        @JsonProperty("schema_version") String schemaVersion,
        @JsonProperty("project_id") String projectId,
        @JsonProperty("project_metadata") ProjectMetadata projectMetadata,
        @JsonProperty("nodes") List<GraphNode> nodes,
        @JsonProperty("edges") List<GraphEdge> edges
) {
}
