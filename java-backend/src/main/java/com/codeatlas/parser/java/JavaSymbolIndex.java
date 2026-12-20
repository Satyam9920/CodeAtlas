package com.codeatlas.parser.java;

import com.github.javaparser.ast.CompilationUnit;
import com.github.javaparser.ast.ImportDeclaration;
import com.github.javaparser.ast.body.TypeDeclaration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * In-memory symbol index populated during Pass 1 for deterministic intra-repository resolution.
 */
final class JavaSymbolIndex {

    record IndexedType(
            String nodeId,
            String qualifiedName,
            String simpleName,
            String packageName,
            String filePath,
            boolean isInterface,
            List<String> superTypeSimpleOrQualifiedNames
    ) {
    }

    record IndexedMethod(
            String nodeId,
            String ownerQualifiedType,
            String methodName,
            int arity
    ) {
    }

    private final Map<String, String> packageNodeIds = new LinkedHashMap<>();
    private final Map<String, IndexedType> typesByQualifiedName = new LinkedHashMap<>();
    private final Map<String, List<IndexedType>> typesBySimpleName = new LinkedHashMap<>();
    private final Map<String, IndexedMethod> methodsByKey = new LinkedHashMap<>();
    private final Map<String, String> typeNodeIdToQualified = new LinkedHashMap<>();

    void registerPackage(String packageName, String packageNodeId) {
        packageNodeIds.putIfAbsent(packageName, packageNodeId);
    }

    Optional<String> findPackageNodeId(String packageName) {
        return Optional.ofNullable(packageNodeIds.get(packageName));
    }

    void registerType(IndexedType type) {
        typesByQualifiedName.put(type.qualifiedName(), type);
        typesBySimpleName.computeIfAbsent(type.simpleName(), k -> new ArrayList<>()).add(type);
        typeNodeIdToQualified.put(type.nodeId(), type.qualifiedName());
    }

    void registerMethod(IndexedMethod method) {
        String key = methodKey(method.ownerQualifiedType(), method.methodName(), method.arity());
        methodsByKey.putIfAbsent(key, method);
    }

    Optional<IndexedType> findTypeByQualifiedName(String qualifiedName) {
        return Optional.ofNullable(typesByQualifiedName.get(qualifiedName));
    }

    Optional<IndexedType> findTypeByNodeId(String nodeId) {
        String qn = typeNodeIdToQualified.get(nodeId);
        return qn == null ? Optional.empty() : findTypeByQualifiedName(qn);
    }

    Optional<IndexedMethod> findMethod(String ownerQualifiedType, String methodName, int arity) {
        IndexedMethod direct = methodsByKey.get(methodKey(ownerQualifiedType, methodName, arity));
        if (direct != null) {
            return Optional.of(direct);
        }
        IndexedType owner = typesByQualifiedName.get(ownerQualifiedType);
        if (owner == null) {
            return Optional.empty();
        }
        return Optional.empty();
    }

    /**
     * Resolves a method along an intra-repository inheritance/interface chain via BFS.
     */
    Optional<IndexedMethod> findMethodInHierarchy(
            CompilationUnit cu,
            String ownerQualifiedType,
            String methodName,
            int arity
    ) {
        Optional<IndexedMethod> direct = findMethod(ownerQualifiedType, methodName, arity);
        if (direct.isPresent()) {
            return direct;
        }
        IndexedType owner = typesByQualifiedName.get(ownerQualifiedType);
        if (owner == null) {
            return Optional.empty();
        }
        for (String superRef : owner.superTypeSimpleOrQualifiedNames()) {
            Optional<IndexedType> superType = resolveTypeName(owner.packageName(), List.of(), superRef);
            if (superType.isEmpty() && cu != null) {
                superType = resolveTypeReference(cu, superRef);
            }
            if (superType.isPresent()) {
                Optional<IndexedMethod> inherited =
                        findMethodInHierarchy(null, superType.get().qualifiedName(), methodName, arity);
                if (inherited.isPresent()) {
                    return inherited;
                }
            }
        }
        return Optional.empty();
    }

    Optional<IndexedType> resolveTypeReference(CompilationUnit cu, String rawTypeName) {
        String packageName = cu.getPackageDeclaration()
                .map(pd -> pd.getName().asString())
                .orElse("");
        return resolveTypeName(packageName, cu.getImports(), rawTypeName);
    }

    Optional<IndexedType> resolveTypeName(
            String currentPackage,
            List<ImportDeclaration> imports,
            String rawTypeName
    ) {
        if (rawTypeName == null || rawTypeName.isBlank()) {
            return Optional.empty();
        }
        String cleanName = stripGenerics(rawTypeName).trim();

        // 1. Exact qualified name match
        IndexedType direct = typesByQualifiedName.get(cleanName);
        if (direct != null) {
            return Optional.of(direct);
        }

        // 2. Explicit non-wildcard type imports (and static nested type imports)
        for (ImportDeclaration imp : imports) {
            if (imp.isAsterisk()) {
                continue;
            }
            String impName = imp.getNameAsString();
            if (impName.equals(cleanName) || impName.endsWith("." + cleanName)) {
                IndexedType matched = typesByQualifiedName.get(impName);
                if (matched != null) {
                    return Optional.of(matched);
                }
            }
        }

        // 3. Same-package resolution
        if (!currentPackage.isEmpty()) {
            IndexedType samePkg = typesByQualifiedName.get(currentPackage + "." + cleanName);
            if (samePkg != null) {
                return Optional.of(samePkg);
            }
        }

        // 4. Wildcard imports
        for (ImportDeclaration imp : imports) {
            if (!imp.isStatic() && imp.isAsterisk()) {
                String candidate = imp.getNameAsString() + "." + cleanName;
                IndexedType matched = typesByQualifiedName.get(candidate);
                if (matched != null) {
                    return Optional.of(matched);
                }
            }
        }

        // 5. Fallback only if uniquely named across repository (no ambiguity)
        List<IndexedType> bySimple = typesBySimpleName.get(cleanName);
        if (bySimple != null && bySimple.size() == 1 && currentPackage.isEmpty()) {
            return Optional.of(bySimple.get(0));
        }

        return Optional.empty();
    }

    static String buildTypeQualifiedName(String packageName, TypeDeclaration<?> typeDecl, String nestedPath) {
        String path = nestedPath != null ? nestedPath : typeDecl.getNameAsString();
        return packageName.isEmpty() ? path : packageName + "." + path;
    }

    static String nestedTypeName(TypeDeclaration<?> decl) {
        List<String> parts = new ArrayList<>();
        parts.add(decl.getNameAsString());
        var current = decl.getParentNode();
        while (current.isPresent()) {
            if (current.get() instanceof TypeDeclaration<?> parentType) {
                parts.add(0, parentType.getNameAsString());
            }
            current = current.get().getParentNode();
        }
        return String.join(".", parts);
    }

    private static String methodKey(String ownerQualifiedType, String methodName, int arity) {
        return ownerQualifiedType + "#" + methodName + "(" + arity + ")";
    }

    private static String stripGenerics(String typeName) {
        int idx = typeName.indexOf('<');
        return idx >= 0 ? typeName.substring(0, idx) : typeName;
    }
}
