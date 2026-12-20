package com.codeatlas.parser.java;

import com.codeatlas.parser.java.JavaSymbolIndex.IndexedMethod;
import com.codeatlas.parser.java.JavaSymbolIndex.IndexedType;
import com.codeatlas.parser.java.model.GraphEdge;
import com.codeatlas.parser.java.model.ParseDiagnostic;
import com.codeatlas.parser.java.model.ParseDiagnostic.DiagnosticCategory;
import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.ImportDeclaration;
import com.github.javaparser.ast.body.BodyDeclaration;
import com.github.javaparser.ast.body.CallableDeclaration;
import com.github.javaparser.ast.body.ClassOrInterfaceDeclaration;
import com.github.javaparser.ast.body.CompactConstructorDeclaration;
import com.github.javaparser.ast.body.ConstructorDeclaration;
import com.github.javaparser.ast.body.FieldDeclaration;
import com.github.javaparser.ast.body.MethodDeclaration;
import com.github.javaparser.ast.body.Parameter;
import com.github.javaparser.ast.body.RecordDeclaration;
import com.github.javaparser.ast.body.TypeDeclaration;
import com.github.javaparser.ast.body.VariableDeclarator;
import com.github.javaparser.ast.expr.Expression;
import com.github.javaparser.ast.expr.FieldAccessExpr;
import com.github.javaparser.ast.expr.MethodCallExpr;
import com.github.javaparser.ast.expr.NameExpr;
import com.github.javaparser.ast.expr.SuperExpr;
import com.github.javaparser.ast.expr.ThisExpr;
import com.github.javaparser.ast.nodeTypes.NodeWithImplements;
import com.github.javaparser.ast.type.ClassOrInterfaceType;
import com.github.javaparser.resolution.declarations.ResolvedMethodDeclaration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Pass 2 relationship extractor for imports, inheritance, interface implementation, and static calls.
 */
final class JavaRelationshipExtractor {

    record ExtractionStats(int resolvedCalls, int unresolvedCalls) {
    }

    private final JavaSymbolIndex index;

    JavaRelationshipExtractor(JavaSymbolIndex index) {
        this.index = index;
    }

    ExtractionStats extractForUnit(
            CompilationUnit cu,
            String relPath,
            List<GraphEdge> edges,
            List<ParseDiagnostic> diagnostics
    ) {
        extractImports(cu, relPath, edges, diagnostics);

        int resolvedCalls = 0;
        int unresolvedCalls = 0;

        for (TypeDeclaration<?> typeDecl : cu.findAll(TypeDeclaration.class)) {
            String nestedPath = JavaSymbolIndex.nestedTypeName(typeDecl);
            String packageName = cu.getPackageDeclaration().map(p -> p.getName().asString()).orElse("");
            String qualifiedName = JavaSymbolIndex.buildTypeQualifiedName(packageName, typeDecl, nestedPath);
            Optional<IndexedType> indexedTypeOpt = index.findTypeByQualifiedName(qualifiedName);
            if (indexedTypeOpt.isEmpty()) {
                continue;
            }
            IndexedType currentType = indexedTypeOpt.get();

            extractInheritance(cu, relPath, typeDecl, currentType, edges);

            Map<String, String> fieldTypes = collectFieldTypes(typeDecl);
            for (CallableDeclaration<?> callable : collectDirectCallables(typeDecl)) {
                String methodNodeId = resolveCallableNodeId(currentType, callable);
                if (methodNodeId == null) {
                    continue;
                }
                Map<String, String> localAndParamTypes = new LinkedHashMap<>(fieldTypes);
                for (Parameter param : callable.getParameters()) {
                    localAndParamTypes.put(param.getNameAsString(), param.getType().asString());
                }
                for (VariableDeclarator localVar : callable.findAll(VariableDeclarator.class)) {
                    localAndParamTypes.put(localVar.getNameAsString(), localVar.getType().asString());
                }

                ExtractionStats stats = extractCallsFromExpressions(
                        cu, relPath, currentType, methodNodeId, localAndParamTypes,
                        callable.findAll(MethodCallExpr.class), edges, diagnostics);
                resolvedCalls += stats.resolvedCalls();
                unresolvedCalls += stats.unresolvedCalls();
            }

            if (typeDecl instanceof RecordDeclaration recordDecl) {
                for (BodyDeclaration<?> member : recordDecl.getMembers()) {
                    if (member instanceof CompactConstructorDeclaration compact) {
                        String methodNodeId = index.findMethod(
                                        currentType.qualifiedName(),
                                        compact.getNameAsString(),
                                        recordDecl.getParameters().size())
                                .map(IndexedMethod::nodeId)
                                .orElse(null);
                        if (methodNodeId == null) {
                            continue;
                        }
                        Map<String, String> localAndParamTypes = new LinkedHashMap<>(fieldTypes);
                        for (VariableDeclarator localVar : compact.getBody().findAll(VariableDeclarator.class)) {
                            localAndParamTypes.put(localVar.getNameAsString(), localVar.getType().asString());
                        }
                        ExtractionStats stats = extractCallsFromExpressions(
                                cu, relPath, currentType, methodNodeId, localAndParamTypes,
                                compact.getBody().findAll(MethodCallExpr.class), edges, diagnostics);
                        resolvedCalls += stats.resolvedCalls();
                        unresolvedCalls += stats.unresolvedCalls();
                    }
                }
            }
        }
        return new ExtractionStats(resolvedCalls, unresolvedCalls);
    }

    private ExtractionStats extractCallsFromExpressions(
            CompilationUnit cu,
            String relPath,
            IndexedType currentType,
            String methodNodeId,
            Map<String, String> localAndParamTypes,
            List<MethodCallExpr> callExprs,
            List<GraphEdge> edges,
            List<ParseDiagnostic> diagnostics
    ) {
        int resolvedCalls = 0;
        int unresolvedCalls = 0;
        for (MethodCallExpr callExpr : callExprs) {
            int line = callExpr.getBegin().map(p -> p.line).orElse(1);
            CallOutcome outcome = resolveMethodCall(
                    cu, currentType, localAndParamTypes, callExpr);
            switch (outcome.status()) {
                case RESOLVED_INTRA_REPO -> {
                    edges.add(new GraphEdge(
                            methodNodeId,
                            outcome.targetMethodNodeId(),
                            "calls",
                            relPath,
                            line,
                            outcome.confidence()
                    ));
                    resolvedCalls++;
                }
                case EXTERNAL -> diagnostics.add(new ParseDiagnostic(
                        DiagnosticCategory.EXTERNAL_CALL,
                        relPath,
                        line,
                        "External call skipped: " + callExpr.getNameAsString()
                ));
                case UNRESOLVED -> {
                    diagnostics.add(new ParseDiagnostic(
                            DiagnosticCategory.UNRESOLVED_CALL,
                            relPath,
                            line,
                            "Unresolved call: " + callExpr
                    ));
                    unresolvedCalls++;
                }
            }
        }
        return new ExtractionStats(resolvedCalls, unresolvedCalls);
    }

    private void extractImports(
            CompilationUnit cu,
            String relPath,
            List<GraphEdge> edges,
            List<ParseDiagnostic> diagnostics
    ) {
        for (ImportDeclaration imp : cu.getImports()) {
            int line = imp.getBegin().map(p -> p.line).orElse(1);
            String impName = imp.getNameAsString();

            if (imp.isStatic()) {
                if (imp.isAsterisk()) {
                    Optional<IndexedType> targetType = index.findTypeByQualifiedName(impName);
                    if (targetType.isPresent()) {
                        edges.add(new GraphEdge(relPath, targetType.get().nodeId(), "imports", relPath, line, "static"));
                    } else {
                        diagnostics.add(new ParseDiagnostic(
                                DiagnosticCategory.EXTERNAL_IMPORT,
                                relPath,
                                line,
                                "External static wildcard import: " + impName + ".*"
                        ));
                    }
                    continue;
                }

                Optional<IndexedType> staticTypeTarget = resolveStaticImportOwner(impName);
                if (staticTypeTarget.isPresent()) {
                    edges.add(new GraphEdge(relPath, staticTypeTarget.get().nodeId(), "imports", relPath, line, "static"));
                } else {
                    diagnostics.add(new ParseDiagnostic(
                            DiagnosticCategory.EXTERNAL_IMPORT,
                            relPath,
                            line,
                            "External or unresolved static import: " + impName
                    ));
                }
                continue;
            }

            if (imp.isAsterisk()) {
                Optional<String> targetNode = index.findPackageNodeId(impName)
                        .or(() -> index.findTypeByQualifiedName(impName).map(IndexedType::nodeId));
                if (targetNode.isPresent()) {
                    edges.add(new GraphEdge(relPath, targetNode.get(), "imports", relPath, line, "static"));
                } else {
                    diagnostics.add(new ParseDiagnostic(
                            DiagnosticCategory.EXTERNAL_IMPORT,
                            relPath,
                            line,
                            "External wildcard import: " + impName + ".*"
                    ));
                }
                continue;
            }

            Optional<IndexedType> targetType = index.findTypeByQualifiedName(impName);
            if (targetType.isPresent()) {
                edges.add(new GraphEdge(relPath, targetType.get().nodeId(), "imports", relPath, line, "static"));
            } else {
                diagnostics.add(new ParseDiagnostic(
                        DiagnosticCategory.EXTERNAL_IMPORT,
                        relPath,
                        line,
                        "External or unresolved import: " + impName
                ));
            }
        }
    }

    private Optional<IndexedType> resolveStaticImportOwner(String qualifiedMember) {
        Optional<IndexedType> nestedType = index.findTypeByQualifiedName(qualifiedMember);
        if (nestedType.isPresent()) {
            return nestedType;
        }
        int lastDot = qualifiedMember.lastIndexOf('.');
        if (lastDot <= 0) {
            return Optional.empty();
        }
        return index.findTypeByQualifiedName(qualifiedMember.substring(0, lastDot));
    }

    private void extractInheritance(
            CompilationUnit cu,
            String relPath,
            TypeDeclaration<?> typeDecl,
            IndexedType currentType,
            List<GraphEdge> edges
    ) {
        int declLine = typeDecl.getBegin().map(p -> p.line).orElse(1);
        if (typeDecl instanceof ClassOrInterfaceDeclaration cid) {
            for (ClassOrInterfaceType ext : cid.getExtendedTypes()) {
                int line = ext.getBegin().map(p -> p.line).orElse(declLine);
                index.resolveTypeReference(cu, ext.getNameWithScope())
                        .ifPresent(target -> edges.add(new GraphEdge(
                                currentType.nodeId(),
                                target.nodeId(),
                                "inherits",
                                relPath,
                                line,
                                "static"
                        )));
            }
        }

        if (typeDecl instanceof NodeWithImplements<?> implNode) {
            for (ClassOrInterfaceType impl : implNode.getImplementedTypes()) {
                int line = impl.getBegin().map(p -> p.line).orElse(declLine);
                index.resolveTypeReference(cu, impl.getNameWithScope())
                        .ifPresent(target -> edges.add(new GraphEdge(
                                currentType.nodeId(),
                                target.nodeId(),
                                "implements",
                                relPath,
                                line,
                                "static"
                        )));
            }
        }
    }

    private enum CallStatus {
        RESOLVED_INTRA_REPO,
        EXTERNAL,
        UNRESOLVED
    }

    private record CallOutcome(CallStatus status, String targetMethodNodeId, String confidence) {
    }

    private CallOutcome resolveMethodCall(
            CompilationUnit cu,
            IndexedType currentType,
            Map<String, String> scopeVarTypes,
            MethodCallExpr callExpr
    ) {
        // 1. Primary path: JavaParser Symbol Solver
        try {
            ResolvedMethodDeclaration resolved = callExpr.resolve();
            String declaringType = resolved.declaringType().getQualifiedName();
            String methodName = resolved.getName();
            int arity = resolved.getNumberOfParams();

            Optional<IndexedMethod> target = index.findMethodInHierarchy(cu, declaringType, methodName, arity);
            if (target.isPresent()) {
                return new CallOutcome(CallStatus.RESOLVED_INTRA_REPO, target.get().nodeId(), "static");
            }
            if (isExternalNamespace(declaringType)) {
                return new CallOutcome(CallStatus.EXTERNAL, null, null);
            }
        } catch (RuntimeException ignored) {
            // Fall through to deterministic AST local resolution
        }

        // 2. Fallback: deterministic intra-repo AST resolution (never guesses across ambiguous types)
        String callName = callExpr.getNameAsString();
        int arity = callExpr.getArguments().size();
        Optional<Expression> scopeOpt = callExpr.getScope();

        if (scopeOpt.isEmpty() || scopeOpt.get() instanceof ThisExpr) {
            Optional<IndexedMethod> localTarget =
                    index.findMethodInHierarchy(cu, currentType.qualifiedName(), callName, arity);
            if (localTarget.isPresent()) {
                return new CallOutcome(CallStatus.RESOLVED_INTRA_REPO, localTarget.get().nodeId(), "inferred_local");
            }
            if (scopeOpt.isEmpty()) {
                Optional<IndexedMethod> staticImported = resolveStaticImportedCall(cu, callName, arity);
                if (staticImported.isPresent()) {
                    return new CallOutcome(
                            CallStatus.RESOLVED_INTRA_REPO, staticImported.get().nodeId(), "inferred_local");
                }
            }
        } else if (scopeOpt.get() instanceof SuperExpr) {
            for (String superRef : currentType.superTypeSimpleOrQualifiedNames()) {
                Optional<IndexedType> superType = index.resolveTypeReference(cu, superRef);
                if (superType.isPresent()) {
                    Optional<IndexedMethod> superMethod =
                            index.findMethodInHierarchy(cu, superType.get().qualifiedName(), callName, arity);
                    if (superMethod.isPresent()) {
                        return new CallOutcome(
                                CallStatus.RESOLVED_INTRA_REPO, superMethod.get().nodeId(), "inferred_local");
                    }
                }
            }
        } else if (scopeOpt.get() instanceof NameExpr nameExpr) {
            String varName = nameExpr.getNameAsString();
            String rawType = scopeVarTypes.get(varName);
            Optional<IndexedType> targetType = rawType != null
                    ? index.resolveTypeReference(cu, rawType)
                    : index.resolveTypeReference(cu, varName);
            if (targetType.isPresent()) {
                Optional<IndexedMethod> targetMethod =
                        index.findMethodInHierarchy(cu, targetType.get().qualifiedName(), callName, arity);
                if (targetMethod.isPresent()) {
                    return new CallOutcome(
                            CallStatus.RESOLVED_INTRA_REPO, targetMethod.get().nodeId(), "inferred_local");
                }
            }
        } else if (scopeOpt.get() instanceof FieldAccessExpr fieldAccess
                && fieldAccess.getScope() instanceof ThisExpr) {
            String rawType = scopeVarTypes.get(fieldAccess.getNameAsString());
            if (rawType != null) {
                Optional<IndexedType> targetType = index.resolveTypeReference(cu, rawType);
                if (targetType.isPresent()) {
                    Optional<IndexedMethod> targetMethod =
                            index.findMethodInHierarchy(cu, targetType.get().qualifiedName(), callName, arity);
                    if (targetMethod.isPresent()) {
                        return new CallOutcome(
                                CallStatus.RESOLVED_INTRA_REPO, targetMethod.get().nodeId(), "inferred_local");
                    }
                }
            }
        }

        return new CallOutcome(CallStatus.UNRESOLVED, null, null);
    }

    private Optional<IndexedMethod> resolveStaticImportedCall(CompilationUnit cu, String callName, int arity) {
        for (ImportDeclaration imp : cu.getImports()) {
            if (!imp.isStatic() || imp.isAsterisk()) {
                continue;
            }
            String impName = imp.getNameAsString();
            int lastDot = impName.lastIndexOf('.');
            if (lastDot <= 0) {
                continue;
            }
            String ownerQualified = impName.substring(0, lastDot);
            String memberName = impName.substring(lastDot + 1);
            if (!memberName.equals(callName)) {
                continue;
            }
            Optional<IndexedType> owner = index.findTypeByQualifiedName(ownerQualified);
            if (owner.isPresent()) {
                Optional<IndexedMethod> hit = index.findMethodInHierarchy(
                        cu, owner.get().qualifiedName(), callName, arity);
                if (hit.isPresent()) {
                    return hit;
                }
            }
        }
        for (ImportDeclaration imp : cu.getImports()) {
            if (!imp.isStatic() || !imp.isAsterisk()) {
                continue;
            }
            Optional<IndexedType> owner = index.findTypeByQualifiedName(imp.getNameAsString());
            if (owner.isPresent()) {
                Optional<IndexedMethod> hit = index.findMethodInHierarchy(
                        cu, owner.get().qualifiedName(), callName, arity);
                if (hit.isPresent()) {
                    return hit;
                }
            }
        }
        return Optional.empty();
    }

    private static Map<String, String> collectFieldTypes(TypeDeclaration<?> typeDecl) {
        Map<String, String> fields = new LinkedHashMap<>();
        if (typeDecl instanceof RecordDeclaration recordDecl) {
            for (Parameter param : recordDecl.getParameters()) {
                fields.put(param.getNameAsString(), param.getType().asString());
            }
        }
        for (BodyDeclaration<?> member : typeDecl.getMembers()) {
            if (member instanceof FieldDeclaration field) {
                String typeName = field.getElementType().asString();
                for (VariableDeclarator var : field.getVariables()) {
                    fields.put(var.getNameAsString(), typeName);
                }
            }
        }
        return fields;
    }

    private static List<CallableDeclaration<?>> collectDirectCallables(TypeDeclaration<?> typeDecl) {
        List<CallableDeclaration<?>> callables = new ArrayList<>();
        for (BodyDeclaration<?> member : typeDecl.getMembers()) {
            if (member instanceof MethodDeclaration || member instanceof ConstructorDeclaration) {
                callables.add((CallableDeclaration<?>) member);
            }
        }
        return callables;
    }

    private String resolveCallableNodeId(IndexedType owner, CallableDeclaration<?> callable) {
        String name = callable.getNameAsString();
        int arity = callable.getParameters().size();
        return index.findMethod(owner.qualifiedName(), name, arity)
                .map(IndexedMethod::nodeId)
                .orElse(null);
    }

    private static boolean isExternalNamespace(String qualifiedType) {
        return qualifiedType.startsWith("java.")
                || qualifiedType.startsWith("javax.")
                || qualifiedType.startsWith("jakarta.")
                || qualifiedType.startsWith("sun.")
                || qualifiedType.startsWith("jdk.");
    }
}
