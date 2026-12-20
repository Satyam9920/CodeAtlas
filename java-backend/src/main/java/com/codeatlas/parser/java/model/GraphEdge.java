package com.codeatlas.parser.java.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * Directed typed graph relationship conforming to graph.v1.schema.json.
 * evidence_file and evidence_line are always serialized (nullable only where schema allows).
 */
public record GraphEdge(
        @JsonProperty("source") String source,
        @JsonProperty("target") String target,
        @JsonProperty("kind") String kind,
        @JsonProperty("evidence_file") String evidenceFile,
        @JsonProperty("evidence_line") Integer evidenceLine,
        @JsonProperty("confidence") String confidence,
        @JsonProperty("derived_from")
        @JsonInclude(JsonInclude.Include.NON_NULL)
        List<String> derivedFrom
) {
    public GraphEdge(
            String source,
            String target,
            String kind,
            String evidenceFile,
            Integer evidenceLine,
            String confidence
    ) {
        this(source, target, kind, evidenceFile, evidenceLine, confidence, null);
    }
}
