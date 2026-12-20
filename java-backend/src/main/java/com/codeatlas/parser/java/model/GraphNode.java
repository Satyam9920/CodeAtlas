package com.codeatlas.parser.java.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.Map;

/**
 * Graph entity node conforming to graph.v1.schema.json.
 * file_path, start_line, and end_line are always serialized (including null for project/package).
 */
public record GraphNode(
        @JsonProperty("id") String id,
        @JsonProperty("name") String name,
        @JsonProperty("kind") String kind,
        @JsonProperty("language") String language,
        @JsonProperty("file_path") String filePath,
        @JsonProperty("start_line") Integer startLine,
        @JsonProperty("end_line") Integer endLine,
        @JsonProperty("metadata")
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Map<String, Object> metadata
) {
    public GraphNode(
            String id,
            String name,
            String kind,
            String language,
            String filePath,
            Integer startLine,
            Integer endLine
    ) {
        this(id, name, kind, language, filePath, startLine, endLine, null);
    }
}
