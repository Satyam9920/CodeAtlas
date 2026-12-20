package com.codeatlas.parser.java;

import com.codeatlas.parser.java.JavaSymbolIndex.IndexedMethod;
import com.codeatlas.parser.java.JavaSymbolIndex.IndexedType;
import com.codeatlas.parser.java.model.GraphDocument;
import com.codeatlas.parser.java.model.GraphEdge;
import com.codeatlas.parser.java.model.GraphNode;
import com.codeatlas.parser.java.model.ParseDiagnostic;
import com.codeatlas.parser.java.model.ParseDiagnostic.DiagnosticCategory;
import com.codeatlas.parser.java.model.ParseDiagnostic.JavaParseResult;
import com.codeatlas.parser.java.model.ProjectMetadata;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.github.javaparser.JavaParser;
import com.github.javaparser.ParseResult;
import com.github.javaparser.ParserConfiguration;
import com.github.javaparser.Problem;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.Modifier;
import com.github.javaparser.ast.body.AnnotationDeclaration;
import com.github.javaparser.ast.body.AnnotationMemberDeclaration;
import com.github.javaparser.ast.body.BodyDeclaration;
import com.github.javaparser.ast.body.CallableDeclaration;
import com.github.javaparser.ast.body.ClassOrInterfaceDeclaration;
import com.github.javaparser.ast.body.CompactConstructorDeclaration;
import com.github.javaparser.ast.body.ConstructorDeclaration;
import com.github.javaparser.ast.body.EnumConstantDeclaration;
import com.github.javaparser.ast.body.EnumDeclaration;
import com.github.javaparser.ast.body.MethodDeclaration;
import com.github.javaparser.ast.body.Parameter;
import com.github.javaparser.ast.body.RecordDeclaration;
import com.github.javaparser.ast.body.TypeDeclaration;
import com.github.javaparser.ast.nodeTypes.NodeWithImplements;
import com.github.javaparser.ast.type.ClassOrInterfaceType;
import com.github.javaparser.symbolsolver.JavaSymbolSolver;
import com.github.javaparser.symbolsolver.resolution.typesolvers.CombinedTypeSolver;
import com.github.javaparser.symbolsolver.resolution.typesolvers.JavaParserTypeSolver;
import com.github.javaparser.symbolsolver.resolution.typesolvers.ReflectionTypeSolver;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;

/**
 * Deterministic static Java source-code parser built on JavaParser AST.
 * Treats analyzed source files strictly as data (never compiles or executes analyzed code).
 */
public class JavaSourceParser {

    public static final String SCHEMA_VERSION = "1.0.0";
    private static final Set<String> IGNORED_DIRS = Set.of(
            ".git", "target", "build", "node_modules", ".gradle", ".idea", ".mvn"
    );

    private final ObjectMapper objectMapper;

    public JavaSourceParser() {
        this.objectMapper = new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);
    }

    /**
     * Discovers and parses all .java files beneath projectRoot into a schema-compliant graph.
     */
    public JavaParseResult parseDirectory(Path projectRoot, String projectId, String projectName)
            throws IOException {
        if (projectRoot == null || !Files.exists(projectRoot) || !Files.isDirectory(projectRoot)) {
            throw new IllegalArgumentException("Project root directory does not exist: " + projectRoot);
        }

        List<Path> javaFiles;
        try (Stream<Path> walk = Files.walk(projectRoot)) {
            javaFiles = walk
                    .filter(Files::isRegularFile)
                    .filter(path -> !isInsideIgnoredDir(projectRoot, path))
                    .filter(path -> path.getFileName().toString().endsWith(".java"))
                    .sorted(Comparator.comparing(p -> toPosixRelativePath(projectRoot, p)))
                    .toList();
        }

        return parseFiles(projectRoot, javaFiles, projectId, projectName, "fixture");
    }

    /**
     * Parses an explicit list of Java file paths relative to projectRoot.
     * Missing or malformed files emit diagnostics without crashing the analysis run.
     */
    public JavaParseResult parseFiles(
            Path projectRoot,
            List<Path> javaFiles,
            String projectId,
            String projectName,
            String sourceType
    ) throws IOException {
        if (projectRoot == null || !Files.exists(projectRoot) || !Files.isDirectory(projectRoot)) {
            throw new IllegalArgumentException("Project root directory does not exist: " + projectRoot);
        }
        String safeProjectId = (projectId == null || projectId.isBlank()) ? "java-project" : projectId;
        String safeName = (projectName == null || projectName.isBlank()) ? safeProjectId : projectName;

        List<ParseDiagnostic> diagnostics = new ArrayList<>();
        if (javaFiles == null || javaFiles.isEmpty()) {
            diagnostics.add(new ParseDiagnostic(
                    DiagnosticCategory.MISSING_INPUT,
                    "",
                    null,
                    "No Java source files found under project root."
            ));
        }

        List<Path> existingFiles = new ArrayList<>();
        if (javaFiles != null) {
            for (Path candidate : javaFiles) {
                if (candidate == null || !Files.isRegularFile(candidate)) {
                    String rel = candidate == null ? "<null>" : toPosixRelativePath(projectRoot, candidate);
                    diagnostics.add(new ParseDiagnostic(
                            DiagnosticCategory.MISSING_INPUT,
                            rel,
                            null,
                            "Java source file does not exist: " + rel
                    ));
                } else {
                    existingFiles.add(candidate);
                }
            }
        }

        List<Path> sourceRoots = detectSourceRoots(projectRoot, existingFiles);
        JavaParser parser = createConfiguredParser(sourceRoots);

        JavaSymbolIndex index = new JavaSymbolIndex();
        Map<String, GraphNode> nodeMap = new LinkedHashMap<>();
        List<GraphEdge> rawEdges = new ArrayList<>();

        String projectNodeId = "project::" + safeProjectId;
        nodeMap.put(projectNodeId, new GraphNode(
                projectNodeId,
                safeProjectId,
                "project",
                "system",
                null,
                null,
                null
        ));

        record ParsedUnit(CompilationUnit unit, String relPath) {
        }

        List<ParsedUnit> parsedUnits = new ArrayList<>();
        int failedFiles = 0;

        // Pass 1: AST parsing + entity indexing
        for (Path javaFile : existingFiles) {
            String relPath = toPosixRelativePath(projectRoot, javaFile);
            String source = Files.readString(javaFile, StandardCharsets.UTF_8);
            int lineCount = countLines(source);

            ParseResult<CompilationUnit> result = parser.parse(source);
            if (!result.isSuccessful() || result.getResult().isEmpty() || !result.getProblems().isEmpty()) {
                failedFiles++;
                for (Problem problem : result.getProblems()) {
                    Integer line = problem.getLocation()
                            .flatMap(loc -> loc.getBegin().getRange())
                            .map(r -> r.begin.line)
                            .orElse(null);
                    diagnostics.add(new ParseDiagnostic(
                            DiagnosticCategory.MALFORMED_FILE,
                            relPath,
                            line,
                            problem.getMessage()
                    ));
                }
                if (result.getProblems().isEmpty()) {
                    diagnostics.add(new ParseDiagnostic(
                            DiagnosticCategory.MALFORMED_FILE,
                            relPath,
                            null,
                            "Failed to parse Java file cleanly."
                    ));
                }
                continue;
            }

            CompilationUnit cu = result.getResult().get();
            parsedUnits.add(new ParsedUnit(cu, relPath));

            String packageName = cu.getPackageDeclaration()
                    .map(pd -> pd.getName().asString())
                    .orElse("");
            int packageLine = cu.getPackageDeclaration()
                    .flatMap(pd -> pd.getBegin())
                    .map(p -> p.line)
                    .orElse(1);

            String parentOfFileId = projectNodeId;
            if (!packageName.isEmpty()) {
                String pkgNodeId = "java::pkg::" + packageName;
                index.registerPackage(packageName, pkgNodeId);
                nodeMap.putIfAbsent(pkgNodeId, new GraphNode(
                        pkgNodeId,
                        packageName,
                        "package",
                        "java",
                        null,
                        null,
                        null
                ));
                rawEdges.add(new GraphEdge(
                        projectNodeId,
                        pkgNodeId,
                        "contains",
                        null,
                        null,
                        "static"
                ));
                parentOfFileId = pkgNodeId;
            }

            String fileName = javaFile.getFileName().toString();
            nodeMap.putIfAbsent(relPath, new GraphNode(
                    relPath,
                    fileName,
                    "file",
                    "java",
                    relPath,
                    1,
                    lineCount
            ));
            rawEdges.add(new GraphEdge(
                    parentOfFileId,
                    relPath,
                    "contains",
                    relPath,
                    packageName.isEmpty() ? 1 : packageLine,
                    "static"
            ));

            indexTypesAndMethods(cu, relPath, packageName, index, nodeMap, rawEdges);
        }

        // Pass 2: Relationship extraction
        JavaRelationshipExtractor extractor = new JavaRelationshipExtractor(index);
        int resolvedCalls = 0;
        int unresolvedCalls = 0;

        for (ParsedUnit pu : parsedUnits) {
            var stats = extractor.extractForUnit(pu.unit(), pu.relPath(), rawEdges, diagnostics);
            resolvedCalls += stats.resolvedCalls();
            unresolvedCalls += stats.unresolvedCalls();
        }

        List<GraphEdge> deduplicatedEdges = deduplicateEdges(rawEdges);

        ProjectMetadata metadata = new ProjectMetadata(
                safeName,
                List.of("java"),
                sourceType,
                existingFiles.size(),
                null,
                "Extracted by CodeAtlas JavaSourceParser (JavaParser AST)."
        );

        GraphDocument document = new GraphDocument(
                SCHEMA_VERSION,
                safeProjectId,
                metadata,
                List.copyOf(nodeMap.values()),
                deduplicatedEdges
        );

        return new JavaParseResult(
                document,
                List.copyOf(diagnostics),
                parsedUnits.size(),
                failedFiles,
                resolvedCalls,
                unresolvedCalls
        );
    }

    public String toJson(GraphDocument graph) throws JsonProcessingException {
        return objectMapper.writeValueAsString(graph);
    }

    private static void indexTypesAndMethods(
            CompilationUnit cu,
            String relPath,
            String packageName,
            JavaSymbolIndex index,
            Map<String, GraphNode> nodeMap,
            List<GraphEdge> edges
    ) {
        for (TypeDeclaration<?> typeDecl : cu.findAll(TypeDeclaration.class)) {
            String nestedPath = JavaSymbolIndex.nestedTypeName(typeDecl);
            String typeNodeId = relPath + "::" + nestedPath;
            boolean isInterfaceLike = (typeDecl instanceof ClassOrInterfaceDeclaration cid && cid.isInterface())
                    || typeDecl instanceof AnnotationDeclaration;
            String kind = isInterfaceLike ? "interface" : "class";
            String declarationKind = resolveDeclarationKind(typeDecl);
            int startLine = typeDecl.getBegin().map(p -> p.line).orElse(1);
            int endLine = typeDecl.getEnd().map(p -> p.line).orElse(startLine);
            String qualifiedName = JavaSymbolIndex.buildTypeQualifiedName(packageName, typeDecl, nestedPath);

            Map<String, Object> typeMeta = new LinkedHashMap<>();
            typeMeta.put("qualified_name", qualifiedName);
            if (!packageName.isEmpty()) {
                typeMeta.put("package_or_module", packageName);
            }
            if (declarationKind != null) {
                typeMeta.put("declaration_kind", declarationKind);
            }
            String visibility = extractVisibility(typeDecl);
            if (!visibility.isEmpty()) {
                typeMeta.put("visibility", visibility);
            }
            if (typeDecl instanceof EnumDeclaration enumDecl && !enumDecl.getEntries().isEmpty()) {
                typeMeta.put("enum_constants", enumDecl.getEntries().stream()
                        .map(EnumConstantDeclaration::getNameAsString)
                        .toList());
            }
            if (typeDecl instanceof RecordDeclaration recordDecl && !recordDecl.getParameters().isEmpty()) {
                typeMeta.put("record_components", recordDecl.getParameters().stream()
                        .map(p -> p.getType().asString() + " " + p.getNameAsString())
                        .toList());
            }

            nodeMap.putIfAbsent(typeNodeId, new GraphNode(
                    typeNodeId,
                    typeDecl.getNameAsString(),
                    kind,
                    "java",
                    relPath,
                    startLine,
                    endLine,
                    typeMeta
            ));

            String containerNodeId = resolveEnclosingContainerId(relPath, typeDecl);
            edges.add(new GraphEdge(containerNodeId, typeNodeId, "contains", relPath, startLine, "static"));

            List<String> superRefs = collectSuperTypeRefs(typeDecl);
            index.registerType(new IndexedType(
                    typeNodeId,
                    qualifiedName,
                    typeDecl.getNameAsString(),
                    packageName,
                    relPath,
                    isInterfaceLike,
                    superRefs
            ));

            for (BodyDeclaration<?> member : typeDecl.getMembers()) {
                if (member instanceof MethodDeclaration || member instanceof ConstructorDeclaration) {
                    CallableDeclaration<?> callable = (CallableDeclaration<?>) member;
                    registerIndexedMethod(
                            relPath,
                            nestedPath,
                            qualifiedName,
                            typeNodeId,
                            callable.getNameAsString(),
                            callable.getParameters(),
                            declarationStartLine(callable, startLine),
                            callable.getEnd().map(p -> p.line).orElse(startLine),
                            index,
                            nodeMap,
                            edges
                    );
                } else if (member instanceof CompactConstructorDeclaration compact
                        && typeDecl instanceof RecordDeclaration recordDecl) {
                    int mStart = declarationStartLine(compact.getModifiers(), compact.getName().getBegin().map(p -> p.line).orElse(startLine));
                    int mEnd = compact.getEnd().map(p -> p.line).orElse(mStart);
                    registerIndexedMethod(
                            relPath,
                            nestedPath,
                            qualifiedName,
                            typeNodeId,
                            compact.getNameAsString(),
                            recordDecl.getParameters(),
                            mStart,
                            mEnd,
                            index,
                            nodeMap,
                            edges
                    );
                } else if (member instanceof AnnotationMemberDeclaration annMember) {
                    int mStart = declarationStartLine(annMember.getModifiers(),
                            annMember.getBegin().map(p -> p.line).orElse(startLine));
                    int mEnd = annMember.getEnd().map(p -> p.line).orElse(mStart);
                    registerIndexedMethod(
                            relPath,
                            nestedPath,
                            qualifiedName,
                            typeNodeId,
                            annMember.getNameAsString(),
                            List.of(),
                            mStart,
                            mEnd,
                            index,
                            nodeMap,
                            edges
                    );
                }
            }
        }
    }

    private static void registerIndexedMethod(
            String relPath,
            String nestedPath,
            String ownerQualifiedName,
            String typeNodeId,
            String methodName,
            List<Parameter> parameters,
            int startLine,
            int endLine,
            JavaSymbolIndex index,
            Map<String, GraphNode> nodeMap,
            List<GraphEdge> edges
    ) {
        int arity = parameters.size();
        String methodNodeId = relPath + "::" + nestedPath + "." + methodName + "(" + arity + ")";
        if (nodeMap.containsKey(methodNodeId)) {
            String paramSig = parameters.stream()
                    .map(p -> p.getType().asString())
                    .reduce((a, b) -> a + "," + b)
                    .orElse("");
            methodNodeId = relPath + "::" + nestedPath + "." + methodName + "(" + paramSig + ")";
        }

        nodeMap.putIfAbsent(methodNodeId, new GraphNode(
                methodNodeId,
                methodName,
                "method",
                "java",
                relPath,
                startLine,
                endLine
        ));
        edges.add(new GraphEdge(typeNodeId, methodNodeId, "contains", relPath, startLine, "static"));
        index.registerMethod(new IndexedMethod(methodNodeId, ownerQualifiedName, methodName, arity));
    }

    private static String resolveDeclarationKind(TypeDeclaration<?> typeDecl) {
        if (typeDecl instanceof EnumDeclaration) {
            return "enum";
        }
        if (typeDecl instanceof RecordDeclaration) {
            return "record";
        }
        if (typeDecl instanceof AnnotationDeclaration) {
            return "annotation";
        }
        return null;
    }

    private static String extractVisibility(TypeDeclaration<?> typeDecl) {
        for (Modifier mod : typeDecl.getModifiers()) {
            Modifier.Keyword kw = mod.getKeyword();
            if (kw == Modifier.Keyword.PUBLIC || kw == Modifier.Keyword.PROTECTED || kw == Modifier.Keyword.PRIVATE) {
                return kw.asString();
            }
        }
        return "";
    }

    private static List<String> collectSuperTypeRefs(TypeDeclaration<?> typeDecl) {
        List<String> superRefs = new ArrayList<>();
        if (typeDecl instanceof ClassOrInterfaceDeclaration cid) {
            for (ClassOrInterfaceType ext : cid.getExtendedTypes()) {
                superRefs.add(ext.getNameWithScope());
            }
            for (ClassOrInterfaceType impl : cid.getImplementedTypes()) {
                superRefs.add(impl.getNameWithScope());
            }
        } else if (typeDecl instanceof NodeWithImplements<?> implDecl) {
            for (ClassOrInterfaceType impl : implDecl.getImplementedTypes()) {
                superRefs.add(impl.getNameWithScope());
            }
        }
        return List.copyOf(superRefs);
    }

    private static int declarationStartLine(CallableDeclaration<?> callable, int fallback) {
        if (!callable.getModifiers().isEmpty()) {
            return callable.getModifiers().get(0).getBegin().map(p -> p.line).orElse(fallback);
        }
        if (callable instanceof MethodDeclaration methodDecl) {
            return methodDecl.getType().getBegin().map(p -> p.line).orElse(fallback);
        }
        return callable.getName().getBegin().map(p -> p.line).orElse(fallback);
    }

    private static int declarationStartLine(List<Modifier> modifiers, int fallback) {
        if (modifiers != null && !modifiers.isEmpty()) {
            return modifiers.get(0).getBegin().map(p -> p.line).orElse(fallback);
        }
        return fallback;
    }

    private static String resolveEnclosingContainerId(String relPath, TypeDeclaration<?> typeDecl) {
        return typeDecl.getParentNode()
                .filter(p -> p instanceof TypeDeclaration<?>)
                .map(p -> relPath + "::" + JavaSymbolIndex.nestedTypeName((TypeDeclaration<?>) p))
                .orElse(relPath);
    }

    private static JavaParser createConfiguredParser(List<Path> sourceRoots) {
        CombinedTypeSolver combinedSolver = new CombinedTypeSolver();
        combinedSolver.add(new ReflectionTypeSolver(false));
        for (Path root : sourceRoots) {
            if (Files.isDirectory(root)) {
                combinedSolver.add(new JavaParserTypeSolver(root));
            }
        }

        ParserConfiguration config = new ParserConfiguration()
                .setLanguageLevel(ParserConfiguration.LanguageLevel.JAVA_17)
                .setSymbolResolver(new JavaSymbolSolver(combinedSolver));
        return new JavaParser(config);
    }

    private static List<Path> detectSourceRoots(Path projectRoot, List<Path> javaFiles) {
        Set<Path> roots = new LinkedHashSet<>();
        Path standardMain = projectRoot.resolve("src/main/java");
        if (Files.isDirectory(standardMain)) {
            roots.add(standardMain);
        }
        for (Path file : javaFiles) {
            String posix = toPosixRelativePath(projectRoot, file);
            int marker = posix.indexOf("src/main/java/");
            if (marker >= 0) {
                roots.add(projectRoot.resolve(posix.substring(0, marker + "src/main/java".length())));
            }
        }
        if (roots.isEmpty()) {
            roots.add(projectRoot);
        }
        return List.copyOf(roots);
    }

    private static List<GraphEdge> deduplicateEdges(List<GraphEdge> rawEdges) {
        Map<String, GraphEdge> unique = new LinkedHashMap<>();
        for (GraphEdge edge : rawEdges) {
            String key = edge.source() + "|" + edge.target() + "|" + edge.kind()
                    + "|" + edge.evidenceFile() + "|" + edge.evidenceLine();
            unique.putIfAbsent(key, edge);
        }
        return List.copyOf(unique.values());
    }

    private static boolean isInsideIgnoredDir(Path root, Path path) {
        Path rel = root.relativize(path);
        for (int i = 0; i < rel.getNameCount() - 1; i++) {
            if (IGNORED_DIRS.contains(rel.getName(i).toString())) {
                return true;
            }
        }
        return false;
    }

    static String toPosixRelativePath(Path root, Path target) {
        return root.toAbsolutePath().normalize()
                .relativize(target.toAbsolutePath().normalize())
                .toString()
                .replace('\\', '/');
    }

    private static int countLines(String source) {
        if (source.isEmpty()) {
            return 1;
        }
        String normalized = source.replace("\r\n", "\n");
        int count = 0;
        for (int i = 0; i < normalized.length(); i++) {
            if (normalized.charAt(i) == '\n') {
                count++;
            }
        }
        if (!normalized.endsWith("\n")) {
            count++;
        }
        return Math.max(1, count);
    }
}
