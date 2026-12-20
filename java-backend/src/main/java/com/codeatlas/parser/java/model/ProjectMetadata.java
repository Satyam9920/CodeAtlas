package com.codeatlas.parser.java.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * Project metadata block required by graph.v1.schema.json.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ProjectMetadata(
        @JsonProperty("name") String name,
        @JsonProperty("languages") List<String> languages,
        @JsonProperty("source_type") String sourceType,
        @JsonProperty("file_count") Integer fileCount,
        @JsonProperty("created_at") String createdAt,
        @JsonProperty("notes") String notes
) {
}
