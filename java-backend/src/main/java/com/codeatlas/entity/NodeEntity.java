package com.codeatlas.entity;

/**
 * Persistence entity mapping to SQLite table `nodes`.
 */
public record NodeEntity(
        Long id,
        String runId,
        String stableKey,
        String name,
        String kind,
        String language,
        String filePath,
        Integer startLine,
        Integer endLine,
        String metadataJson
) {
}
