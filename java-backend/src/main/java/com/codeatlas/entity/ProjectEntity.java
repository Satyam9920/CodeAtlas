package com.codeatlas.entity;

/**
 * Persistence entity mapping to SQLite table `projects`.
 */
public record ProjectEntity(
        String id,
        String name,
        String createdAt,
        String languageSummary,
        String status
) {
}
