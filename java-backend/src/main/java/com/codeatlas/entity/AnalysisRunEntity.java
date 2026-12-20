package com.codeatlas.entity;

/**
 * Persistence entity mapping to SQLite table `analysis_runs`.
 */
public record AnalysisRunEntity(
        String id,
        String projectId,
        String startedAt,
        String finishedAt,
        String status,
        String schemaVersion,
        String errorSummary
) {
}
