package com.codeatlas.parser.java;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.codeatlas.parser.java.model.GraphDocument;
import com.codeatlas.parser.java.model.GraphEdge;
import com.codeatlas.parser.java.model.GraphNode;
import com.codeatlas.parser.java.model.ParseDiagnostic.DiagnosticCategory;
import com.codeatlas.parser.java.model.ParseDiagnostic.JavaParseResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class JavaSourceParserTest {

    private static final Path REPO_ROOT = Path.of("..").toAbsolutePath().normalize();
    private static final Path JAVA_SAMPLE_MINI = REPO_ROOT.resolve("sample-repositories/java-sample-mini");
    private static final Path EXPECTED_GRAPH_JSON =
            REPO_ROOT.resolve("shared/graph-schema/fixtures/java-sample-mini.expected-graph.json");

    private final JavaSourceParser parser = new JavaSourceParser();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void extractsPackagesInterfacesClassesMethodsAndLocationsFromSampleMini() throws IOException {
        JavaParseResult result = parser.parseDirectory(JAVA_SAMPLE_MINI, "java-sample-mini", "Java Sample Mini");
        GraphDocument doc = result.graph();

        assertEquals("1.0.0", doc.schemaVersion());
        assertEquals("java-sample-mini", doc.projectId());
        assertEquals(5, result.parsedFileCount());
        assertEquals(0, result.failedFileCount());

        Map<String, GraphNode> byId = doc.nodes().stream()
                .collect(Collectors.toMap(GraphNode::id, n -> n));

        // Packages
        assertTrue(byId.containsKey("java::pkg::com.example.core"));
        assertTrue(byId.containsKey("java::pkg::com.example.service"));
        assertTrue(byId.containsKey("java::pkg::com.example.billing"));
        assertTrue(byId.containsKey("java::pkg::com.example.api"));
        assertEquals("package", byId.get("java::pkg::com.example.core").kind());

        // Interface
        GraphNode identifiable = byId.get("src/main/java/com/example/core/Identifiable.java::Identifiable");
        assertEquals("interface", identifiable.kind());
        assertEquals("java", identifiable.language());
        assertEquals(3, identifiable.startLine());
        assertEquals(5, identifiable.endLine());

        // Class
        GraphNode orderService = byId.get("src/main/java/com/example/service/OrderService.java::OrderService");
        assertEquals("class", orderService.kind());
        assertEquals(6, orderService.startLine());
        assertEquals(21, orderService.endLine());

        // Methods & Constructors
        assertTrue(byId.containsKey("src/main/java/com/example/core/Identifiable.java::Identifiable.getId(0)"));
        assertTrue(byId.containsKey("src/main/java/com/example/core/BaseEntity.java::BaseEntity.BaseEntity(1)"));
        assertTrue(byId.containsKey("src/main/java/com/example/service/OrderService.java::OrderService.createOrder(2)"));
    }

    @Test
    void extractsImportsInheritanceImplementationMethodCallsAndCircularEdges() throws IOException {
        JavaParseResult result = parser.parseDirectory(JAVA_SAMPLE_MINI, "java-sample-mini", "Java Sample Mini");
        List<GraphEdge> edges = result.graph().edges();

        // Imports
        assertTrue(hasEdge(edges,
                "src/main/java/com/example/service/OrderService.java",
                "src/main/java/com/example/billing/BillingService.java::BillingService",
                "imports", 3));
        assertTrue(hasEdge(edges,
                "src/main/java/com/example/billing/BillingService.java",
                "src/main/java/com/example/service/OrderService.java::OrderService",
                "imports", 3));

        // Interface implementation & inheritance
        assertTrue(hasEdge(edges,
                "src/main/java/com/example/core/BaseEntity.java::BaseEntity",
                "src/main/java/com/example/core/Identifiable.java::Identifiable",
                "implements", 3));
        assertTrue(hasEdge(edges,
                "src/main/java/com/example/service/OrderService.java::OrderService",
                "src/main/java/com/example/core/BaseEntity.java::BaseEntity",
                "inherits", 6));

        // Statically identifiable method calls (forming OrderService <-> BillingService cycle)
        assertTrue(hasEdge(edges,
                "src/main/java/com/example/service/OrderService.java::OrderService.createOrder(2)",
                "src/main/java/com/example/billing/BillingService.java::BillingService.charge(2)",
                "calls", 15));
        assertTrue(hasEdge(edges,
                "src/main/java/com/example/billing/BillingService.java::BillingService.notifyFailure(1)",
                "src/main/java/com/example/service/OrderService.java::OrderService.cancelOrder(1)",
                "calls", 21));

        // Verify circular dependency cycle exists across extracted file-mapped edges
        boolean orderImportsBilling = hasEdge(edges,
                "src/main/java/com/example/service/OrderService.java",
                "src/main/java/com/example/billing/BillingService.java::BillingService",
                "imports", 3);
        boolean billingImportsOrder = hasEdge(edges,
                "src/main/java/com/example/billing/BillingService.java",
                "src/main/java/com/example/service/OrderService.java::OrderService",
                "imports", 3);
        assertTrue(orderImportsBilling && billingImportsOrder);
    }

    @Test
    void matchesExpectedNodesAndRawEdgesInJavaSampleMiniFixture() throws IOException {
        JavaParseResult result = parser.parseDirectory(JAVA_SAMPLE_MINI, "java-sample-mini", "Java Sample Mini");
        GraphDocument actual = result.graph();

        JsonNode expectedRoot = objectMapper.readTree(EXPECTED_GRAPH_JSON.toFile());

        // Compare exact node set (id, name, kind, language, file_path, start_line, end_line)
        Set<String> expectedNodes = new HashSet<>();
        for (JsonNode n : expectedRoot.get("nodes")) {
            expectedNodes.add(nodeSignature(
                    n.get("id").asText(),
                    n.get("name").asText(),
                    n.get("kind").asText(),
                    n.get("language").asText(),
                    n.get("file_path").isNull() ? null : n.get("file_path").asText(),
                    n.get("start_line").isNull() ? null : n.get("start_line").asInt(),
                    n.get("end_line").isNull() ? null : n.get("end_line").asInt()
            ));
        }

        Set<String> actualNodes = actual.nodes().stream()
                .map(n -> nodeSignature(
                        n.id(), n.name(), n.kind(), n.language(), n.filePath(), n.startLine(), n.endLine()))
                .collect(Collectors.toSet());

        assertEquals(expectedNodes.size(), actual.nodes().size(), "No duplicate nodes allowed");
        assertEquals(expectedNodes, actualNodes, "Extracted nodes must match expected fixture");

        // Compare all raw AST edges (contains, imports, inherits, implements, calls).
        // Note: expected-graph.json also contains normalized file-level 'depends_on' edges,
        // which are synthesized in Phase 3 by the Graph Normalizer.
        Set<String> expectedRawEdges = new HashSet<>();
        for (JsonNode e : expectedRoot.get("edges")) {
            String kind = e.get("kind").asText();
            if ("depends_on".equals(kind)) {
                continue;
            }
            expectedRawEdges.add(edgeSignature(
                    e.get("source").asText(),
                    e.get("target").asText(),
                    kind,
                    e.get("evidence_file").isNull() ? null : e.get("evidence_file").asText(),
                    e.get("evidence_line").isNull() ? null : e.get("evidence_line").asInt()
            ));
        }

        Set<String> actualEdges = actual.edges().stream()
                .map(e -> edgeSignature(
                        e.source(), e.target(), e.kind(), e.evidenceFile(), e.evidenceLine()))
                .collect(Collectors.toSet());

        assertEquals(actualEdges.size(), actual.edges().size(), "No duplicate edges allowed");
        assertEquals(expectedRawEdges, actualEdges, "Extracted raw edges must match expected fixture");

        // Write actual serialized JSON artifact inside java-backend/target for schema validation
        Path outputArtifact = Path.of("target/test-artifacts/java-sample-mini.actual-graph.json");
        Files.createDirectories(outputArtifact.getParent());
        Files.writeString(outputArtifact, parser.toJson(actual), StandardCharsets.UTF_8);
        assertTrue(Files.isRegularFile(outputArtifact));
    }

    @Test
    void handlesMalformedJavaFileWithoutCrashingValidFiles(@TempDir Path tempDir) throws IOException {
        Path validFile = tempDir.resolve("src/main/java/com/demo/ValidService.java");
        Path brokenFile = tempDir.resolve("src/main/java/com/demo/BrokenService.java");
        Files.createDirectories(validFile.getParent());

        Files.writeString(validFile, """
                package com.demo;
                public class ValidService {
                    public void ping() {}
                }
                """, StandardCharsets.UTF_8);
        Files.writeString(brokenFile, """
                package com.demo;
                public class BrokenService {
                    public void broken( {
                """, StandardCharsets.UTF_8);

        JavaParseResult result = parser.parseDirectory(tempDir, "malformed-test", "Malformed Test");

        assertEquals(1, result.parsedFileCount());
        assertEquals(1, result.failedFileCount());
        assertTrue(result.diagnostics().stream()
                .anyMatch(d -> d.category() == DiagnosticCategory.MALFORMED_FILE
                        && d.filePath().endsWith("BrokenService.java")));
        assertTrue(result.graph().nodes().stream()
                .anyMatch(n -> n.id().endsWith("ValidService.java::ValidService")));
    }

    @Test
    void distinguishesResolvedExternalAndUnresolvedMethodCalls(@TempDir Path tempDir) throws IOException {
        Path file = tempDir.resolve("src/main/java/com/demo/Caller.java");
        Files.createDirectories(file.getParent());
        Files.writeString(file, """
                package com.demo;
                import java.util.ArrayList;
                import java.util.List;
                public class Caller {
                    public void run(Object dynamicTarget) {
                        helper();
                        List<String> items = new ArrayList<>();
                        items.size();
                        dynamicTarget.toString();
                        unknownReceiver().mysteryCall();
                    }
                    private void helper() {}
                }
                """, StandardCharsets.UTF_8);

        JavaParseResult result = parser.parseDirectory(tempDir, "calls-test", "Calls Test");

        // Resolved intra-repo call: Caller.run -> Caller.helper
        assertEquals(1, result.resolvedCallCount());
        assertTrue(hasEdge(result.graph().edges(),
                "src/main/java/com/demo/Caller.java::Caller.run(1)",
                "src/main/java/com/demo/Caller.java::Caller.helper(0)",
                "calls", 6));

        // External JDK calls and external imports must NOT fabricate graph edges
        assertFalse(result.graph().edges().stream()
                .anyMatch(e -> e.target().contains("ArrayList") || e.target().contains("List")));
        assertTrue(result.diagnostics().stream()
                .anyMatch(d -> d.category() == DiagnosticCategory.EXTERNAL_IMPORT));
        assertTrue(result.diagnostics().stream()
                .anyMatch(d -> d.category() == DiagnosticCategory.EXTERNAL_CALL));

        // Unresolved call must be recorded as diagnostic rather than fabricated edge
        assertTrue(result.unresolvedCallCount() >= 1);
        assertTrue(result.diagnostics().stream()
                .anyMatch(d -> d.category() == DiagnosticCategory.UNRESOLVED_CALL
                        && d.message().contains("mysteryCall")));
    }

    @Test
    void handlesMissingDirectoryAndMissingFilesGracefully(@TempDir Path tempDir) throws IOException {
        Path nonexistentDir = tempDir.resolve("does-not-exist");
        assertThrows(IllegalArgumentException.class,
                () -> parser.parseDirectory(nonexistentDir, "missing", "Missing"));

        Path missingJavaFile = tempDir.resolve("src/Missing.java");
        JavaParseResult result = parser.parseFiles(
                tempDir, List.of(missingJavaFile), "missing-file-test", "Missing File Test", "fixture");

        assertEquals(0, result.parsedFileCount());
        assertTrue(result.diagnostics().stream()
                .anyMatch(d -> d.category() == DiagnosticCategory.MISSING_INPUT));
        assertEquals(1, result.graph().nodes().size()); // project root node only
    }

    @Test
    void extractsEnumRecordAnnotationDeclarationsAndStaticImportsWithoutFalseDiagnostics(@TempDir Path tempDir)
            throws IOException {
        Path audited = tempDir.resolve("src/main/java/com/demo/core/Audited.java");
        Path identifiable = tempDir.resolve("src/main/java/com/demo/core/Identifiable.java");
        Path status = tempDir.resolve("src/main/java/com/demo/core/Status.java");
        Path orderItem = tempDir.resolve("src/main/java/com/demo/core/OrderItem.java");
        Path mathHelper = tempDir.resolve("src/main/java/com/demo/util/MathHelper.java");
        Path runner = tempDir.resolve("src/main/java/com/demo/app/OrderRunner.java");
        Files.createDirectories(audited.getParent());
        Files.createDirectories(mathHelper.getParent());
        Files.createDirectories(runner.getParent());

        Files.writeString(audited, """
                package com.demo.core;
                public @interface Audited {
                    String action() default "exec";
                    int level() default 1;
                }
                """, StandardCharsets.UTF_8);

        Files.writeString(identifiable, """
                package com.demo.core;
                public interface Identifiable {
                    String id();
                }
                """, StandardCharsets.UTF_8);

        Files.writeString(status, """
                package com.demo.core;
                public enum Status implements Identifiable {
                    ACTIVE("A"),
                    ARCHIVED("X");

                    private final String code;

                    Status(String code) {
                        this.code = code;
                    }

                    @Override
                    public String id() {
                        return code;
                    }

                    public boolean isTerminal() {
                        return this == ARCHIVED;
                    }
                }
                """, StandardCharsets.UTF_8);

        Files.writeString(orderItem, """
                package com.demo.core;
                public record OrderItem(String itemId, Status status) implements Identifiable {
                    public OrderItem {
                        itemId = normalize(itemId);
                    }

                    private static String normalize(String raw) {
                        return raw;
                    }

                    @Override
                    public String id() {
                        return itemId;
                    }
                }
                """, StandardCharsets.UTF_8);

        Files.writeString(mathHelper, """
                package com.demo.util;
                public class MathHelper {
                    public static int clamp(int value) {
                        return value < 0 ? 0 : value;
                    }

                    public static int unusedHelper(int value) {
                        return value;
                    }
                }
                """, StandardCharsets.UTF_8);

        Files.writeString(runner, """
                package com.demo.app;
                import com.demo.core.Audited;
                import com.demo.core.OrderItem;
                import com.demo.core.Status;
                import static com.demo.util.MathHelper.clamp;
                import static com.demo.core.Status.*;

                @Audited(action = "process")
                public class OrderRunner {
                    public boolean process(OrderItem item) {
                        int safe = clamp(10);
                        boolean ended = item.status().isTerminal();
                        return safe > 0 && !ended && item.id() != null;
                    }
                }
                """, StandardCharsets.UTF_8);

        JavaParseResult result = parser.parseDirectory(tempDir, "java17-acc1", "Java17 ACC1");
        assertEquals(6, result.parsedFileCount());
        assertEquals(0, result.failedFileCount());

        Map<String, GraphNode> nodes = result.graph().nodes().stream()
                .collect(Collectors.toMap(GraphNode::id, n -> n));
        List<GraphEdge> edges = result.graph().edges();

        // 1. @interface Audited -> interface with metadata.declaration_kind="annotation", source coordinates, members & imports
        GraphNode auditedNode = nodes.get("src/main/java/com/demo/core/Audited.java::Audited");
        assertEquals("interface", auditedNode.kind());
        assertEquals("java", auditedNode.language());
        assertEquals("src/main/java/com/demo/core/Audited.java", auditedNode.filePath());
        assertEquals(2, auditedNode.startLine());
        assertEquals(5, auditedNode.endLine());
        assertEquals("com.demo.core.Audited", auditedNode.metadata().get("qualified_name"));
        assertEquals("com.demo.core", auditedNode.metadata().get("package_or_module"));
        assertEquals("annotation", auditedNode.metadata().get("declaration_kind"));
        assertEquals("public", auditedNode.metadata().get("visibility"));
        GraphNode actionMember = nodes.get("src/main/java/com/demo/core/Audited.java::Audited.action(0)");
        assertEquals("method", actionMember.kind());
        assertEquals(3, actionMember.startLine());
        GraphNode levelMember = nodes.get("src/main/java/com/demo/core/Audited.java::Audited.level(0)");
        assertEquals("method", levelMember.kind());
        assertEquals(4, levelMember.startLine());
        assertTrue(hasEdge(edges,
                auditedNode.id(),
                "src/main/java/com/demo/core/Audited.java::Audited.action(0)",
                "contains", 3));
        assertTrue(hasEdge(edges,
                "src/main/java/com/demo/app/OrderRunner.java",
                "src/main/java/com/demo/core/Audited.java::Audited",
                "imports", 2));

        // 2. enum Status -> class with metadata.declaration_kind="enum", enum_constants, implements Identifiable, ctor & methods
        GraphNode statusNode = nodes.get("src/main/java/com/demo/core/Status.java::Status");
        assertEquals("class", statusNode.kind());
        assertEquals("com.demo.core.Status", statusNode.metadata().get("qualified_name"));
        assertEquals("enum", statusNode.metadata().get("declaration_kind"));
        assertEquals(List.of("ACTIVE", "ARCHIVED"), statusNode.metadata().get("enum_constants"));
        assertEquals(2, statusNode.startLine());
        assertEquals(20, statusNode.endLine());
        assertTrue(nodes.containsKey("src/main/java/com/demo/core/Status.java::Status.Status(1)"));
        assertTrue(nodes.containsKey("src/main/java/com/demo/core/Status.java::Status.id(0)"));
        assertTrue(nodes.containsKey("src/main/java/com/demo/core/Status.java::Status.isTerminal(0)"));
        assertTrue(edges.stream().anyMatch(e ->
                e.source().equals(statusNode.id())
                        && e.target().equals("src/main/java/com/demo/core/Identifiable.java::Identifiable")
                        && e.kind().equals("implements")));

        // 3. record OrderItem -> class with metadata.declaration_kind="record", record_components, implements, compact ctor & methods
        GraphNode recordNode = nodes.get("src/main/java/com/demo/core/OrderItem.java::OrderItem");
        assertEquals("class", recordNode.kind());
        assertEquals("com.demo.core.OrderItem", recordNode.metadata().get("qualified_name"));
        assertEquals("record", recordNode.metadata().get("declaration_kind"));
        assertEquals(List.of("String itemId", "Status status"), recordNode.metadata().get("record_components"));
        assertEquals(2, recordNode.startLine());
        assertEquals(15, recordNode.endLine());
        assertTrue(nodes.containsKey("src/main/java/com/demo/core/OrderItem.java::OrderItem.OrderItem(2)"));
        assertTrue(nodes.containsKey("src/main/java/com/demo/core/OrderItem.java::OrderItem.normalize(1)"));
        assertTrue(nodes.containsKey("src/main/java/com/demo/core/OrderItem.java::OrderItem.id(0)"));
        assertTrue(edges.stream().anyMatch(e ->
                e.source().equals("src/main/java/com/demo/core/OrderItem.java::OrderItem.OrderItem(2)")
                        && e.target().equals("src/main/java/com/demo/core/OrderItem.java::OrderItem.normalize(1)")
                        && e.kind().equals("calls")));
        assertTrue(edges.stream().anyMatch(e ->
                e.source().equals(recordNode.id())
                        && e.target().equals("src/main/java/com/demo/core/Identifiable.java::Identifiable")
                        && e.kind().equals("implements")));

        // Verify regular class and interface declarations preserve clean metadata without spurious declaration_kind
        GraphNode identifiableNode = nodes.get("src/main/java/com/demo/core/Identifiable.java::Identifiable");
        assertEquals("interface", identifiableNode.kind());
        assertFalse(identifiableNode.metadata().containsKey("declaration_kind"));
        GraphNode mathNode = nodes.get("src/main/java/com/demo/util/MathHelper.java::MathHelper");
        assertEquals("class", mathNode.kind());
        assertFalse(mathNode.metadata().containsKey("declaration_kind"));

        // 4. static imports resolve to owning type cleanly without false wildcard method explosion or EXTERNAL_IMPORT
        assertTrue(hasEdge(edges,
                "src/main/java/com/demo/app/OrderRunner.java",
                "src/main/java/com/demo/util/MathHelper.java::MathHelper",
                "imports", 5));
        assertTrue(hasEdge(edges,
                "src/main/java/com/demo/app/OrderRunner.java",
                "src/main/java/com/demo/core/Status.java::Status",
                "imports", 6));
        assertTrue(edges.stream().anyMatch(e ->
                e.source().equals("src/main/java/com/demo/app/OrderRunner.java::OrderRunner.process(1)")
                        && e.target().equals("src/main/java/com/demo/util/MathHelper.java::MathHelper.clamp(1)")
                        && e.kind().equals("calls")));
        assertFalse(edges.stream().anyMatch(e ->
                e.kind().equals("imports") && e.target().contains("unusedHelper")));
        assertFalse(edges.stream().anyMatch(e ->
                e.kind().equals("imports") && e.target().endsWith("Status.isTerminal(0)")));
        assertFalse(result.diagnostics().stream()
                .anyMatch(d -> d.category() == DiagnosticCategory.EXTERNAL_IMPORT));
    }

    private static boolean hasEdge(
            List<GraphEdge> edges, String source, String target, String kind, int line) {
        return edges.stream().anyMatch(e ->
                e.source().equals(source)
                        && e.target().equals(target)
                        && e.kind().equals(kind)
                        && Integer.valueOf(line).equals(e.evidenceLine()));
    }

    private static String nodeSignature(
            String id, String name, String kind, String language, String filePath, Integer start, Integer end) {
        return id + "|" + name + "|" + kind + "|" + language + "|" + filePath + "|" + start + "|" + end;
    }

    private static String edgeSignature(
            String source, String target, String kind, String evidenceFile, Integer evidenceLine) {
        return source + "->" + target + "|" + kind + "|" + evidenceFile + ":" + evidenceLine;
    }
}
