package com.codeatlas.entity;

/**
 * Persistence entity mapping to SQLite table `metrics`.
 */
public record MetricEntity(
        Long id,
        String runId,
        String metricName,
        String subjectId,
        Double value,
        String detailsJson
) {
}
