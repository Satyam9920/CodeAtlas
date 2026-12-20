package com.codeatlas.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.Map;

public record ProjectResponse(
        @JsonProperty("project_id") String projectId,
        @JsonProperty("run_id") String runId,
        @JsonProperty("name") String name,
        @JsonProperty("status") String status,
        @JsonProperty("created_at") String createdAt,
        @JsonProperty("language_summary") Map<String, Object> languageSummary,
        @JsonProperty("summary_counts") Map<String, Object> summaryCounts,
        @JsonProperty("latest_run") AnalysisRunResponse latestRun,
        @JsonProperty("diagnostics") Map<String, Object> diagnostics
) {
}
