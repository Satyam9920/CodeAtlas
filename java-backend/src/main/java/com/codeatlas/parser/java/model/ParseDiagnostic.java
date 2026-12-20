package com.codeatlas.parser.java.model;

import java.util.List;

/**
 * Non-fatal diagnostic emitted during static Java parsing.
 */
public record ParseDiagnostic(
        DiagnosticCategory category,
        String filePath,
        Integer line,
        String message
) {
    public enum DiagnosticCategory {
        MALFORMED_FILE,
        UNRESOLVED_CALL,
        EXTERNAL_IMPORT,
        EXTERNAL_CALL,
        MISSING_INPUT
    }

    /**
     * Full parser output separating the schema-valid GraphDocument from resolution diagnostics.
     */
    public record JavaParseResult(
            GraphDocument graph,
            List<ParseDiagnostic> diagnostics,
            int parsedFileCount,
            int failedFileCount,
            int resolvedCallCount,
            int unresolvedCallCount
    ) {
    }
}
