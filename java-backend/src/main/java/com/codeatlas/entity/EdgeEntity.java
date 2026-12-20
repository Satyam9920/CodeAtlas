package com.codeatlas.entity;

/**
 * Persistence entity mapping to SQLite table `edges`.
 */
public record EdgeEntity(
        Long id,
        String runId,
        String sourceId,
        String targetId,
        String kind,
        String evidenceFile,
        Integer evidenceLine,
        String confidence,
        String derivedFromJson
) {
}
