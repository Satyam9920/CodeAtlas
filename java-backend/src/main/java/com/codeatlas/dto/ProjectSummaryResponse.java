package com.codeatlas.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.Map;

public record ProjectSummaryResponse(
        @JsonProperty("project_id") String projectId,
        @JsonProperty("name") String name,
        @JsonProperty("created_at") String createdAt,
        @JsonProperty("language_summary") Map<String, Object> languageSummary,
        @JsonProperty("status") String status
) {
}
