package com.codeatlas.service;

import com.codeatlas.config.CodeAtlasProperties;
import com.codeatlas.exception.UnprocessableArchiveException;
import com.codeatlas.parser.java.model.GraphDocument;
import com.codeatlas.parser.java.model.GraphEdge;
import com.codeatlas.parser.java.model.GraphNode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.networknt.schema.JsonSchema;
import com.networknt.schema.JsonSchemaFactory;
import com.networknt.schema.SpecVersion;
import com.networknt.schema.ValidationMessage;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;

/**
 * Validates generated GraphDocument objects against shared/graph-schema/graph.v1.schema.json
 * and verifies referential/line-range semantic integrity.
 */
@Service
public class GraphSchemaValidator {

    private final ObjectMapper objectMapper;
    private final JsonSchema jsonSchema;

    public GraphSchemaValidator(CodeAtlasProperties properties, ObjectMapper objectMapper) throws IOException {
        this.objectMapper = objectMapper;
        Path schemaPath = resolveSchemaPath(properties.getSchemaPath());
        JsonSchemaFactory factory = JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012);
        try (InputStream in = Files.newInputStream(schemaPath)) {
            this.jsonSchema = factory.getSchema(in);
        }
    }

    public List<String> validate(GraphDocument document) {
        List<String> errors = new ArrayList<>();
        JsonNode jsonNode = objectMapper.valueToTree(document);
        Set<ValidationMessage> schemaViolations = jsonSchema.validate(jsonNode);
        for (ValidationMessage msg : schemaViolations) {
            errors.add("Schema violation: " + msg.getMessage());
        }
        if (!errors.isEmpty()) {
            return errors;
        }

        Set<String> nodeIds = new HashSet<>();
        for (GraphNode node : document.nodes()) {
            if (!nodeIds.add(node.id())) {
                errors.add("Duplicate node id: " + node.id());
            }
            if (node.startLine() != null && node.endLine() != null && node.endLine() < node.startLine()) {
                errors.add("Invalid line range for node " + node.id());
            }
        }

        for (GraphEdge edge : document.edges()) {
            if (!nodeIds.contains(edge.source())) {
                errors.add("Edge references missing source node: " + edge.source());
            }
            if (!nodeIds.contains(edge.target())) {
                errors.add("Edge references missing target node: " + edge.target());
            }
        }

        return errors;
    }

    public void validateOrThrow(GraphDocument document) {
        List<String> errors = validate(document);
        if (!errors.isEmpty()) {
            throw new UnprocessableArchiveException(
                    "SCHEMA_VALIDATION_FAILED",
                    "Generated graph failed shared schema validation: " + errors.get(0)
            );
        }
    }

    private static Path resolveSchemaPath(String configured) throws IOException {
        List<Path> candidates = List.of(
                Path.of(configured).toAbsolutePath().normalize(),
                Path.of("shared/graph-schema/graph.v1.schema.json").toAbsolutePath().normalize(),
                Path.of("../shared/graph-schema/graph.v1.schema.json").toAbsolutePath().normalize()
        );
        for (Path candidate : candidates) {
            if (Files.isRegularFile(candidate)) {
                return candidate;
            }
        }
        throw new IOException("Could not locate shared graph schema at configured path: " + configured);
    }
}
