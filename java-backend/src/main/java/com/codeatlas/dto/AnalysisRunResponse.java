package com.codeatlas.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record AnalysisRunResponse(
        @JsonProperty("run_id") String runId,
        @JsonProperty("project_id") String projectId,
        @JsonProperty("started_at") String startedAt,
        @JsonProperty("finished_at") String finishedAt,
        @JsonProperty("status") String status,
        @JsonProperty("schema_version") String schemaVersion,
        @JsonProperty("error_summary") String errorSummary
) {
}
