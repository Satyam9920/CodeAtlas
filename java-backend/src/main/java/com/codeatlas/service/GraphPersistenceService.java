package com.codeatlas.service;

import com.codeatlas.client.python.PythonAnalysisClient;
import com.codeatlas.client.python.PythonServiceDtos.CycleRecord;
import com.codeatlas.client.python.PythonServiceDtos.EvidenceStepRecord;
import com.codeatlas.client.python.PythonServiceDtos.ImpactedNodeRecord;
import com.codeatlas.client.python.PythonServiceDtos.NodeMetricRecord;
import com.codeatlas.client.python.PythonServiceDtos.PythonFilterRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonImpactRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonImpactResponse;
import com.codeatlas.client.python.PythonServiceDtos.PythonMetricsRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonMetricsResponse;
import com.codeatlas.dto.GraphQueryResponse;
import com.codeatlas.dto.NodeDetailResponse;
import com.codeatlas.entity.AnalysisRunEntity;
import com.codeatlas.entity.EdgeEntity;
import com.codeatlas.entity.MetricEntity;
import com.codeatlas.entity.NodeEntity;
import com.codeatlas.entity.ProjectEntity;
import com.codeatlas.exception.BadRequestException;
import com.codeatlas.exception.ConflictException;
import com.codeatlas.exception.ResourceNotFoundException;
import com.codeatlas.parser.java.model.GraphDocument;
import com.codeatlas.parser.java.model.GraphEdge;
import com.codeatlas.parser.java.model.GraphNode;
import com.codeatlas.parser.java.model.ParseDiagnostic;
import com.codeatlas.parser.java.model.ProjectMetadata;
import com.codeatlas.repository.AnalysisRunRepository;
import com.codeatlas.repository.GraphEdgeRepository;
import com.codeatlas.repository.GraphNodeRepository;
import com.codeatlas.repository.MetricRepository;
import com.codeatlas.repository.ProjectRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional persistence and filtered retrieval for CodeAtlas graphs, metrics, diagnostics, impact, and reports.
 */
@Service
public class GraphPersistenceService {

    private static final int DEFAULT_LIMIT = 300;
    private static final int MAX_LIMIT = 1500;
    private static final Set<String> ALLOWED_LANGUAGES = Set.of("all", "java", "python");
    private static final Set<String> ALLOWED_NODE_KINDS = Set.of(
            "project", "package", "module", "file", "class", "interface", "function", "method");
    private static final Set<String> ALLOWED_EDGE_KINDS = Set.of(
            "imports", "contains", "inherits", "implements", "calls", "depends_on");
    private static final Map<String, List<String>> METRIC_NODE_KINDS_BY_EDGE_KIND = Map.of(
            "depends_on", List.of("file"),
            "imports", List.of("file", "module", "package", "class", "interface", "function"),
            "inherits", List.of("class", "interface"),
            "implements", List.of("class", "interface"),
            "calls", List.of("function", "method")
    );
    private static final String DEFAULT_CAVEAT = "Metrics indicate structural review candidates, not proof of poor design.";

    private final ProjectRepository projectRepository;
    private final AnalysisRunRepository runRepository;
    private final GraphNodeRepository nodeRepository;
    private final GraphEdgeRepository edgeRepository;
    private final MetricRepository metricRepository;
    private final PythonAnalysisClient pythonAnalysisClient;
    private final ObjectMapper objectMapper;

    public GraphPersistenceService(
            ProjectRepository projectRepository,
            AnalysisRunRepository runRepository,
            GraphNodeRepository nodeRepository,
            GraphEdgeRepository edgeRepository,
            MetricRepository metricRepository,
            PythonAnalysisClient pythonAnalysisClient,
            ObjectMapper objectMapper
    ) {
        this.projectRepository = projectRepository;
        this.runRepository = runRepository;
        this.nodeRepository = nodeRepository;
        this.edgeRepository = edgeRepository;
        this.metricRepository = metricRepository;
        this.pythonAnalysisClient = pythonAnalysisClient;
        this.objectMapper = objectMapper;
    }

    /**
     * Convenience overload preserved for unit/rollback tests that only pass raw parse results.
     */
    @Transactional
    public void saveGraphResult(
            String projectId,
            String runId,
            GraphDocument graph,
            List<ParseDiagnostic> diagnostics,
            int parsedFiles,
            int failedFiles
    ) {
        List<Map<String, Object>> normalizedDiagnostics = diagnostics == null
                ? List.of()
                : diagnostics.stream()
                        .map(d -> {
                            Map<String, Object> row = new LinkedHashMap<>();
                            row.put("category", d.category().name());
                            row.put("file_path", d.filePath());
                            row.put("line", d.line());
                            row.put("message", d.message());
                            row.put("language", "java");
                            return row;
                        })
                        .toList();

        saveAnalysisResult(
                projectId,
                runId,
                graph,
                normalizedDiagnostics,
                Map.of(),
                List.of(),
                List.of(),
                DEFAULT_CAVEAT,
                parsedFiles,
                failedFiles
        );
    }

    @Transactional
    public void saveAnalysisResult(
            String projectId,
            String runId,
            GraphDocument graph,
            List<Map<String, Object>> diagnostics,
            Map<String, Object> summary,
            List<CycleRecord> cycles,
            List<NodeMetricRecord> nodeMetrics,
            String caveat,
            int parsedFiles,
            int failedFiles
    ) {
        AnalysisRunEntity run = runRepository.findByIdAndProjectId(runId, projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Analysis run not found: " + runId));
        if ("COMPLETED".equals(run.status()) || nodeRepository.countByRunId(runId) > 0) {
            throw new ConflictException(
                    "DUPLICATE_ANALYSIS_RUN",
                    "Analysis run has already been persisted and cannot be overwritten."
            );
        }

        List<NodeEntity> nodeEntities = graph.nodes().stream()
                .map(n -> new NodeEntity(
                        null,
                        runId,
                        n.id(),
                        n.name(),
                        n.kind(),
                        n.language(),
                        n.filePath(),
                        n.startLine(),
                        n.endLine(),
                        serializeJsonOrNull(n.metadata())
                ))
                .toList();

        List<EdgeEntity> edgeEntities = graph.edges().stream()
                .map(e -> new EdgeEntity(
                        null,
                        runId,
                        e.source(),
                        e.target(),
                        e.kind(),
                        e.evidenceFile(),
                        e.evidenceLine(),
                        e.confidence(),
                        serializeJsonOrNull(e.derivedFrom())
                ))
                .toList();

        nodeRepository.insertBatch(nodeEntities);
        edgeRepository.insertBatch(edgeEntities);

        List<MetricEntity> metricsToPersist = new ArrayList<>();
        List<Map<String, Object>> safeDiagnostics = diagnostics == null ? List.of() : diagnostics;
        List<CycleRecord> safeCycles = cycles == null ? List.of() : cycles;
        List<NodeMetricRecord> safeNodeMetrics = nodeMetrics == null ? List.of() : nodeMetrics;

        if (summary != null && !summary.isEmpty()) {
            Map<String, Object> summaryPayload = new LinkedHashMap<>(summary);
            summaryPayload.put("caveat", caveat != null ? caveat : DEFAULT_CAVEAT);
            metricsToPersist.add(new MetricEntity(
                    null,
                    runId,
                    "repo_summary",
                    "PROJECT",
                    (double) nodeEntities.size(),
                    serializeJsonOrEmpty(summaryPayload)
            ));
        }

        for (CycleRecord cycle : safeCycles) {
            Map<String, Object> cycleDetails = new LinkedHashMap<>();
            cycleDetails.put("scc_id", cycle.sccId());
            cycleDetails.put("edge_kind", cycle.edgeKind());
            cycleDetails.put("members", cycle.members());
            cycleDetails.put("cycle_path", cycle.cyclePath());
            cycleDetails.put("sample_path", cycle.cyclePath());
            cycleDetails.put("is_self_loop", cycle.isSelfLoop());
            metricsToPersist.add(new MetricEntity(
                    null,
                    runId,
                    "scc_cycle",
                    cycle.sccId(),
                    (double) cycle.members().size(),
                    serializeJsonOrEmpty(cycleDetails)
            ));
        }

        for (NodeMetricRecord nm : safeNodeMetrics) {
            Map<String, Object> nodeDetails = new LinkedHashMap<>();
            nodeDetails.put("node_id", nm.nodeId());
            nodeDetails.put("name", nm.name());
            nodeDetails.put("kind", nm.kind());
            nodeDetails.put("language", nm.language());
            nodeDetails.put("in_degree", nm.inDegree());
            nodeDetails.put("out_degree", nm.outDegree());
            nodeDetails.put("total_degree", nm.totalDegree());
            nodeDetails.put("direct_dependencies_count", nm.directDependenciesCount());
            nodeDetails.put("direct_dependents_count", nm.directDependentsCount());
            nodeDetails.put("direct_dependencies", nm.directDependencies());
            nodeDetails.put("direct_dependents", nm.directDependents());
            nodeDetails.put("in_cycle", nm.inCycle());
            nodeDetails.put("scc_id", nm.sccId());
            metricsToPersist.add(new MetricEntity(
                    null,
                    runId,
                    "node_coupling",
                    nm.nodeId(),
                    (double) nm.inDegree(),
                    serializeJsonOrEmpty(nodeDetails)
            ));
        }

        Map<String, Object> parseSummaryDetails = new LinkedHashMap<>();
        parseSummaryDetails.put("total_nodes", nodeEntities.size());
        parseSummaryDetails.put("total_edges", edgeEntities.size());
        parseSummaryDetails.put("cycle_count", safeCycles.size());
        parseSummaryDetails.put("parsed_files", parsedFiles);
        parseSummaryDetails.put("failed_files", failedFiles);
        parseSummaryDetails.put("diagnostic_count", safeDiagnostics.size());
        metricsToPersist.add(new MetricEntity(
                null,
                runId,
                "parse_summary",
                "PROJECT",
                (double) nodeEntities.size(),
                serializeJsonOrEmpty(parseSummaryDetails)
        ));

        if (!safeDiagnostics.isEmpty()) {
            metricsToPersist.add(new MetricEntity(
                    null,
                    runId,
                    "parse_diagnostics",
                    "PROJECT",
                    (double) safeDiagnostics.size(),
                    serializeJsonOrEmpty(safeDiagnostics)
            ));
        }

        metricRepository.insertBatch(metricsToPersist);

        String finishedAt = Instant.now().toString();
        String diagnosticSummary = failedFiles > 0
                ? failedFiles + " source file(s) failed to parse; partial graph persisted."
                : null;
        runRepository.updateCompletion(runId, finishedAt, "COMPLETED", diagnosticSummary);
        projectRepository.updateStatus(projectId, "COMPLETED");
    }

    @Transactional(readOnly = true)
    public GraphQueryResponse getGraph(
            String projectId,
            String runId,
            String language,
            String granularity,
            List<String> nodeKinds,
            List<String> edgeKinds,
            String search,
            Integer limit,
            Integer offset
    ) {
        return getGraph(projectId, runId, language, granularity, nodeKinds, edgeKinds, search, null, null, limit, offset);
    }

    @Transactional(readOnly = true)
    public GraphQueryResponse getGraph(
            String projectId,
            String runId,
            String language,
            String granularity,
            List<String> nodeKinds,
            List<String> edgeKinds,
            String search,
            String focusNodeId,
            Integer depth,
            Integer limit,
            Integer offset
    ) {
        String normalizedLang = validateLanguageParam(language);
        List<String> validatedEdgeKinds = validateAllowedList(edgeKinds, ALLOWED_EDGE_KINDS, "INVALID_EDGE_KIND", "edgeKind");
        List<String> validatedNodeKinds = validateAllowedList(nodeKinds, ALLOWED_NODE_KINDS, "INVALID_NODE_KIND", "nodeKind");
        List<String> effectiveNodeKinds = resolveNodeKindsForGranularity(granularity, validatedNodeKinds);

        ProjectEntity project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found: " + projectId));
        AnalysisRunEntity run = resolveRun(project.id(), runId);

        int safeLimit = limit == null ? DEFAULT_LIMIT : Math.min(Math.max(1, limit), MAX_LIMIT);
        int safeOffset = offset == null ? 0 : Math.max(0, offset);

        long totalMatching;
        List<GraphNode> resultNodes;
        List<GraphEdge> resultEdges;
        Integer appliedDepth = null;

        if (focusNodeId != null && !focusNodeId.isBlank()) {
            int safeDepth = depth == null ? 1 : depth;
            if (safeDepth < 0 || safeDepth > 3) {
                throw new BadRequestException("INVALID_DEPTH", "depth must be between 0 and 3.");
            }
            appliedDepth = safeDepth;

            nodeRepository.findByRunIdAndStableKey(run.id(), focusNodeId)
                    .orElseThrow(() -> new ResourceNotFoundException("Focus node not found: " + focusNodeId));

            GraphDocument fullDoc = loadGraphDocument(project, run);
            List<String> langList = (normalizedLang == null || "all".equals(normalizedLang))
                    ? null
                    : List.of(normalizedLang);
            GraphDocument filtered = pythonAnalysisClient.filterGraph(new PythonFilterRequest(
                    fullDoc,
                    langList,
                    effectiveNodeKinds,
                    validatedEdgeKinds,
                    null,
                    search,
                    focusNodeId,
                    safeDepth
            ));

            List<GraphNode> allFilteredNodes = filtered.nodes();
            totalMatching = allFilteredNodes.size();
            int fromIndex = Math.min(safeOffset, allFilteredNodes.size());
            int toIndex = Math.min(fromIndex + safeLimit, allFilteredNodes.size());
            resultNodes = allFilteredNodes.subList(fromIndex, toIndex);

            Set<String> pagedIds = resultNodes.stream().map(GraphNode::id).collect(Collectors.toSet());
            resultEdges = filtered.edges().stream()
                    .filter(e -> pagedIds.contains(e.source()) && pagedIds.contains(e.target()))
                    .toList();
        } else {
            totalMatching = nodeRepository.countFiltered(run.id(), normalizedLang, effectiveNodeKinds, search);
            List<NodeEntity> matchingNodes = nodeRepository.findFiltered(
                    run.id(), normalizedLang, effectiveNodeKinds, search, safeLimit, safeOffset);

            Set<String> nodeKeys = matchingNodes.stream()
                    .map(NodeEntity::stableKey)
                    .collect(Collectors.toSet());
            List<EdgeEntity> matchingEdges = edgeRepository.findByRunIdAndNodeSubset(
                    run.id(), nodeKeys, validatedEdgeKinds);

            resultNodes = matchingNodes.stream().map(this::toGraphNode).toList();
            resultEdges = matchingEdges.stream().map(this::toGraphEdge).toList();
        }

        Map<String, Object> filtersApplied = new LinkedHashMap<>();
        filtersApplied.put("language", normalizedLang == null ? "all" : normalizedLang);
        if (granularity != null && !granularity.isBlank()) {
            filtersApplied.put("granularity", granularity.toLowerCase(Locale.ROOT));
        }
        if (effectiveNodeKinds != null && !effectiveNodeKinds.isEmpty()) {
            filtersApplied.put("nodeKind", effectiveNodeKinds);
        }
        if (validatedEdgeKinds != null && !validatedEdgeKinds.isEmpty()) {
            filtersApplied.put("edgeKind", validatedEdgeKinds);
        }
        if (search != null && !search.isBlank()) {
            filtersApplied.put("search", search.trim());
        }
        if (focusNodeId != null && !focusNodeId.isBlank()) {
            filtersApplied.put("focusNodeId", focusNodeId);
            filtersApplied.put("depth", appliedDepth);
        }
        filtersApplied.put("limit", safeLimit);
        filtersApplied.put("offset", safeOffset);

        boolean truncated = safeOffset + resultNodes.size() < totalMatching;

        return new GraphQueryResponse(
                project.id(),
                run.id(),
                run.schemaVersion(),
                filtersApplied,
                totalMatching,
                truncated,
                resultNodes,
                resultEdges
        );
    }

    @Transactional(readOnly = true)
    public NodeDetailResponse getNodeDetails(String projectId, String runId, String nodeId) {
        ProjectEntity project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found: " + projectId));
        AnalysisRunEntity run = resolveRun(project.id(), runId);

        NodeEntity nodeEntity = nodeRepository.findByRunIdAndStableKey(run.id(), nodeId)
                .orElseThrow(() -> new ResourceNotFoundException("Node not found: " + nodeId));

        List<EdgeEntity> incoming = edgeRepository.findIncomingByNode(run.id(), nodeEntity.stableKey());
        List<EdgeEntity> outgoing = edgeRepository.findOutgoingByNode(run.id(), nodeEntity.stableKey());

        return new NodeDetailResponse(
                project.id(),
                run.id(),
                toGraphNode(nodeEntity),
                incoming.stream().map(this::toGraphEdge).toList(),
                outgoing.stream().map(this::toGraphEdge).toList()
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getMetrics(
            String projectId,
            String runId,
            String edgeKind,
            String sortBy,
            Integer limit
    ) {
        ProjectEntity project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found: " + projectId));
        AnalysisRunEntity run = resolveCompletedOrExplicitRun(project.id(), runId);
        String activeEdgeKind = (edgeKind == null || edgeKind.isBlank())
                ? "depends_on"
                : edgeKind.trim().toLowerCase(Locale.ROOT);
        List<String> targetNodeKinds = resolveNodeKindsForMetricEdgeKind(activeEdgeKind);
        String activeSortBy = validateSortBy(sortBy);
        int safeLimit = limit == null ? 100 : Math.min(Math.max(1, limit), MAX_LIMIT);

        List<MetricEntity> persistedSummaries = metricRepository.findByRunIdAndMetricName(run.id(), "repo_summary");
        if ("depends_on".equals(activeEdgeKind) && !persistedSummaries.isEmpty()) {
            Map<String, Object> summaryMap = new LinkedHashMap<>(parseJsonMap(persistedSummaries.get(0).detailsJson()));
            Object caveatObj = summaryMap.remove("caveat");
            String caveat = caveatObj instanceof String str && !str.isBlank() ? str : DEFAULT_CAVEAT;

            List<Map<String, Object>> cycles = metricRepository.findByRunIdAndMetricName(run.id(), "scc_cycle")
                    .stream()
                    .map(m -> parseJsonMap(m.detailsJson()))
                    .toList();

            List<Map<String, Object>> nodeMetrics = metricRepository.findByRunIdAndMetricName(run.id(), "node_coupling")
                    .stream()
                    .map(m -> parseJsonMap(m.detailsJson()))
                    .sorted(metricComparator(activeSortBy))
                    .limit(safeLimit)
                    .toList();

            return buildMetricsResponsePayload(project.id(), run.id(), activeEdgeKind, summaryMap, cycles, nodeMetrics, caveat);
        }

        // Dynamic edgeKind (e.g. imports, calls, inherits, implements) or fallback: evaluate via Python NetworkX engine
        GraphDocument doc = loadGraphDocument(project, run);
        PythonMetricsResponse computed = pythonAnalysisClient.computeMetrics(
                new PythonMetricsRequest(doc, activeEdgeKind, targetNodeKinds));

        List<Map<String, Object>> cycles = computed.cycles().stream()
                .map(c -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("scc_id", c.sccId());
                    m.put("edge_kind", c.edgeKind());
                    m.put("members", c.members());
                    m.put("cycle_path", c.cyclePath());
                    m.put("sample_path", c.cyclePath());
                    m.put("is_self_loop", c.isSelfLoop());
                    return m;
                })
                .toList();

        List<Map<String, Object>> nodeMetrics = computed.nodeMetrics().stream()
                .map(nm -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("node_id", nm.nodeId());
                    m.put("name", nm.name());
                    m.put("kind", nm.kind());
                    m.put("language", nm.language());
                    m.put("in_degree", nm.inDegree());
                    m.put("out_degree", nm.outDegree());
                    m.put("total_degree", nm.totalDegree());
                    m.put("direct_dependencies_count", nm.directDependenciesCount());
                    m.put("direct_dependents_count", nm.directDependentsCount());
                    m.put("direct_dependencies", nm.directDependencies());
                    m.put("direct_dependents", nm.directDependents());
                    m.put("in_cycle", nm.inCycle());
                    m.put("scc_id", nm.sccId());
                    return m;
                })
                .sorted(metricComparator(activeSortBy))
                .limit(safeLimit)
                .toList();

        return buildMetricsResponsePayload(
                project.id(),
                run.id(),
                activeEdgeKind,
                computed.summary(),
                cycles,
                nodeMetrics,
                computed.caveat() != null ? computed.caveat() : DEFAULT_CAVEAT
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getImpact(
            String projectId,
            String runId,
            String nodeId,
            Integer maxHops,
            List<String> edgeKinds
    ) {
        if (nodeId == null || nodeId.isBlank()) {
            throw new BadRequestException("MISSING_TARGET_NODE", "Query or path parameter 'nodeId' is required.");
        }
        int safeHops = maxHops == null ? 3 : maxHops;
        if (safeHops < 0 || safeHops > 6) {
            throw new BadRequestException("INVALID_MAX_HOPS", "maxHops must be between 0 and 6.");
        }
        List<String> effectiveEdgeKinds = (edgeKinds == null || edgeKinds.isEmpty())
                ? List.of("depends_on")
                : edgeKinds;

        ProjectEntity project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found: " + projectId));
        AnalysisRunEntity run = resolveCompletedOrExplicitRun(project.id(), runId);

        nodeRepository.findByRunIdAndStableKey(run.id(), nodeId)
                .orElseThrow(() -> new ResourceNotFoundException("Target node not found: " + nodeId));

        GraphDocument doc = loadGraphDocument(project, run);
        PythonImpactResponse impact = pythonAnalysisClient.analyzeImpact(
                new PythonImpactRequest(doc, nodeId, safeHops, effectiveEdgeKinds));

        List<Map<String, Object>> impactedNodes = impact.potentialImpactSet().stream()
                .map(this::toPublicImpactedNode)
                .toList();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("project_id", project.id());
        response.put("run_id", run.id());
        response.put("target_node", impact.targetNode());
        response.put("max_hops", impact.maxHops());
        response.put("edge_kinds_traversed", impact.edgeKindsTraversed());
        response.put("label", "Potential Impact Set (static reverse dependency traversal; not a guarantee of runtime failure)");
        response.put("disclaimer", impact.disclaimer());
        response.put("total_impacted_nodes", impact.totalImpactedNodes());
        response.put("direct_impact_count", impact.directImpactCount());
        response.put("indirect_impact_count", impact.indirectImpactCount());
        response.put("impacted_nodes", impactedNodes);
        response.put("potential_impact_set", impactedNodes);
        return response;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> buildJsonReport(String projectId, String runId) {
        ProjectEntity project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found: " + projectId));
        AnalysisRunEntity run = resolveCompletedOrExplicitRun(project.id(), runId);
        Map<String, Object> metrics = getMetrics(projectId, run.id(), "depends_on", "in_degree", MAX_LIMIT);
        GraphDocument doc = loadGraphDocument(project, run);
        List<Map<String, Object>> diagnostics = getPersistedDiagnostics(run.id());

        Map<String, Object> report = new LinkedHashMap<>();
        report.put("schema_version", run.schemaVersion());
        report.put("project_id", project.id());
        report.put("run_id", run.id());
        report.put("project_name", project.name());
        report.put("status", run.status());
        report.put("created_at", project.createdAt());
        report.put("language_summary", parseJsonMap(project.languageSummary()));
        report.put("summary", metrics.get("summary"));
        report.put("cycles", metrics.get("cycles"));
        report.put("node_metrics", metrics.get("node_metrics"));
        report.put("nodes", doc.nodes());
        report.put("edges", doc.edges());
        report.put("diagnostics", Map.of("warnings", diagnostics));
        report.put("caveat", metrics.get("caveat"));
        return report;
    }

    @Transactional(readOnly = true)
    public String buildCsvReport(String projectId, String runId) {
        ProjectEntity project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found: " + projectId));
        AnalysisRunEntity run = resolveCompletedOrExplicitRun(project.id(), runId);
        Map<String, Object> metrics = getMetrics(projectId, run.id(), "depends_on", "in_degree", MAX_LIMIT);
        List<EdgeEntity> edges = edgeRepository.findByRunId(run.id());

        StringBuilder csv = new StringBuilder();
        csv.append("record_type,id_or_source,name_or_target,kind,language,in_degree,out_degree,total_degree,in_cycle,scc_id,evidence_file,evidence_line\n");

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> nodeMetrics = (List<Map<String, Object>>) metrics.getOrDefault("node_metrics", List.of());
        for (Map<String, Object> nm : nodeMetrics) {
            csv.append(csvRow(
                    "NODE_METRIC",
                    nm.get("node_id"),
                    nm.get("name"),
                    nm.get("kind"),
                    nm.get("language"),
                    nm.get("in_degree"),
                    nm.get("out_degree"),
                    nm.get("total_degree"),
                    nm.get("in_cycle"),
                    nm.get("scc_id"),
                    "",
                    ""
            ));
        }

        for (EdgeEntity edge : edges) {
            if ("contains".equals(edge.kind())) {
                continue;
            }
            csv.append(csvRow(
                    "EDGE",
                    edge.sourceId(),
                    edge.targetId(),
                    edge.kind(),
                    "",
                    "",
                    "",
                    "",
                    "",
                    "",
                    edge.evidenceFile(),
                    edge.evidenceLine()
            ));
        }
        return csv.toString();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getPersistedDiagnostics(String runId) {
        List<MetricEntity> rows = metricRepository.findByRunIdAndMetricName(runId, "parse_diagnostics");
        if (rows.isEmpty()) {
            return List.of();
        }
        String json = rows.get(0).detailsJson();
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (JsonProcessingException ex) {
            return List.of();
        }
    }

    @Transactional(readOnly = true)
    public long getPersistedCycleCount(String runId) {
        return metricRepository.countByRunIdAndMetricName(runId, "scc_cycle");
    }

    private GraphDocument loadGraphDocument(ProjectEntity project, AnalysisRunEntity run) {
        List<GraphNode> nodes = nodeRepository.findByRunId(run.id()).stream()
                .map(this::toGraphNode)
                .toList();
        List<GraphEdge> edges = edgeRepository.findByRunId(run.id()).stream()
                .map(this::toGraphEdge)
                .toList();
        List<String> languages = nodes.stream()
                .map(GraphNode::language)
                .filter(lang -> "java".equals(lang) || "python".equals(lang))
                .distinct()
                .sorted()
                .toList();
        if (languages.isEmpty()) {
            languages = List.of("java");
        }
        int fileCount = (int) nodes.stream().filter(n -> "file".equals(n.kind())).count();
        ProjectMetadata metadata = new ProjectMetadata(
                project.name(),
                languages,
                "zip",
                fileCount,
                project.createdAt(),
                null
        );
        return new GraphDocument(run.schemaVersion(), project.id(), metadata, nodes, edges);
    }

    private AnalysisRunEntity resolveRun(String projectId, String runId) {
        if (runId != null && !runId.isBlank()) {
            return runRepository.findByIdAndProjectId(runId, projectId)
                    .orElseThrow(() -> new ResourceNotFoundException("Analysis run not found: " + runId));
        }
        return runRepository.findLatestCompletedByProjectId(projectId)
                .or(() -> runRepository.findLatestByProjectId(projectId))
                .orElseThrow(() -> new ResourceNotFoundException("No analysis runs found for project: " + projectId));
    }

    private AnalysisRunEntity resolveCompletedOrExplicitRun(String projectId, String runId) {
        AnalysisRunEntity run = resolveRun(projectId, runId);
        if (!"COMPLETED".equals(run.status())) {
            throw new BadRequestException(
                    "ANALYSIS_NOT_COMPLETED",
                    "Analysis run '" + run.id() + "' is not completed (status: " + run.status() + ")."
            );
        }
        return run;
    }

    private static String validateLanguageParam(String language) {
        if (language == null || language.isBlank()) {
            return null;
        }
        String normalized = language.trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_LANGUAGES.contains(normalized)) {
            throw new BadRequestException(
                    "INVALID_LANGUAGE",
                    "Unsupported language '" + language + "'. Allowed: all, java, python."
            );
        }
        return normalized;
    }

    private static List<String> validateAllowedList(
            List<String> values,
            Set<String> allowed,
            String errorCode,
            String paramName
    ) {
        if (values == null || values.isEmpty()) {
            return values;
        }
        List<String> cleaned = values.stream()
                .filter(v -> v != null && !v.isBlank())
                .map(v -> v.trim().toLowerCase(Locale.ROOT))
                .toList();
        for (String val : cleaned) {
            if (!allowed.contains(val)) {
                throw new BadRequestException(
                        errorCode,
                        "Unsupported " + paramName + " '" + val + "'. Allowed: " + allowed
                );
            }
        }
        return cleaned.isEmpty() ? null : cleaned;
    }

    private static List<String> resolveNodeKindsForGranularity(String granularity, List<String> explicitNodeKinds) {
        if (explicitNodeKinds != null && !explicitNodeKinds.isEmpty()) {
            return explicitNodeKinds;
        }
        if (granularity == null || granularity.isBlank() || "all".equalsIgnoreCase(granularity)) {
            return explicitNodeKinds;
        }
        if ("file".equalsIgnoreCase(granularity)) {
            return List.of("file");
        }
        if ("symbol".equalsIgnoreCase(granularity)) {
            return List.of("class", "interface", "function", "method");
        }
        throw new BadRequestException(
                "INVALID_GRANULARITY",
                "Unsupported granularity '" + granularity + "'. Allowed: file, symbol, all."
        );
    }

    private static List<String> resolveNodeKindsForMetricEdgeKind(String edgeKind) {
        List<String> nodeKinds = METRIC_NODE_KINDS_BY_EDGE_KIND.get(edgeKind);
        if (nodeKinds == null) {
            throw new BadRequestException(
                    "INVALID_EDGE_KIND",
                    "Unsupported metrics edgeKind '" + edgeKind
                            + "'. Allowed: depends_on, imports, inherits, implements, calls."
            );
        }
        return nodeKinds;
    }

    private static String validateSortBy(String sortBy) {
        if (sortBy == null || sortBy.isBlank()) {
            return "in_degree";
        }
        String normalized = sortBy.trim().toLowerCase(Locale.ROOT);
        if (!Set.of("in_degree", "out_degree", "total_degree").contains(normalized)) {
            throw new BadRequestException(
                    "INVALID_SORT_BY",
                    "Unsupported sortBy '" + sortBy + "'. Allowed: in_degree, out_degree, total_degree."
            );
        }
        return normalized;
    }

    private static Comparator<Map<String, Object>> metricComparator(String sortBy) {
        return (a, b) -> {
            int cmp = Integer.compare(intVal(b.get(sortBy)), intVal(a.get(sortBy)));
            if (cmp != 0) {
                return cmp;
            }
            int inCmp = Integer.compare(intVal(b.get("in_degree")), intVal(a.get("in_degree")));
            if (inCmp != 0) {
                return inCmp;
            }
            return String.valueOf(a.get("node_id")).compareTo(String.valueOf(b.get("node_id")));
        };
    }

    private static int intVal(Object raw) {
        return raw instanceof Number num ? num.intValue() : 0;
    }

    private static Map<String, Object> buildMetricsResponsePayload(
            String projectId,
            String runId,
            String edgeKind,
            Map<String, Object> summary,
            List<Map<String, Object>> cycles,
            List<Map<String, Object>> nodeMetrics,
            String caveat
    ) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("project_id", projectId);
        payload.put("run_id", runId);
        payload.put("analysis_edge_kind", edgeKind);
        payload.put("summary", summary);
        payload.put("cycles", cycles);
        payload.put("node_metrics", nodeMetrics);
        payload.put("caveat", caveat);
        return payload;
    }

    private Map<String, Object> toPublicImpactedNode(ImpactedNodeRecord record) {
        List<Map<String, Object>> shortestPath = new ArrayList<>();
        if (record.evidenceSteps() != null) {
            for (EvidenceStepRecord step : record.evidenceSteps()) {
                Map<String, Object> stepMap = new LinkedHashMap<>();
                stepMap.put("from", step.from());
                stepMap.put("to", step.to());
                stepMap.put("kinds", step.kinds());
                stepMap.put("kind", step.kinds() != null && !step.kinds().isEmpty() ? step.kinds().get(0) : "depends_on");
                stepMap.put("evidence_file", step.evidenceFile());
                stepMap.put("evidence_line", step.evidenceLine());
                shortestPath.add(stepMap);
            }
        }
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("node_id", record.nodeId());
        item.put("name", record.name());
        item.put("kind", record.kind());
        item.put("language", record.language());
        item.put("file_path", record.filePath());
        item.put("hop_distance", record.hopDistance());
        item.put("impact_tier", record.impactTier());
        item.put("path", record.path());
        item.put("shortest_path", shortestPath);
        item.put("evidence_steps", shortestPath);
        return item;
    }

    private GraphNode toGraphNode(NodeEntity entity) {
        Map<String, Object> meta = null;
        if (entity.metadataJson() != null && !entity.metadataJson().isBlank()) {
            try {
                meta = objectMapper.readValue(entity.metadataJson(), new TypeReference<>() {});
            } catch (JsonProcessingException ignored) {
                meta = null;
            }
        }
        return new GraphNode(
                entity.stableKey(),
                entity.name(),
                entity.kind(),
                entity.language(),
                entity.filePath(),
                entity.startLine(),
                entity.endLine(),
                meta
        );
    }

    private GraphEdge toGraphEdge(EdgeEntity entity) {
        List<String> derived = null;
        if (entity.derivedFromJson() != null && !entity.derivedFromJson().isBlank()) {
            try {
                derived = objectMapper.readValue(entity.derivedFromJson(), new TypeReference<>() {});
            } catch (JsonProcessingException ignored) {
                derived = null;
            }
        }
        return new GraphEdge(
                entity.sourceId(),
                entity.targetId(),
                entity.kind(),
                entity.evidenceFile(),
                entity.evidenceLine(),
                entity.confidence(),
                derived
        );
    }

    private Map<String, Object> parseJsonMap(String json) {
        if (json == null || json.isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (JsonProcessingException ex) {
            return Map.of();
        }
    }

    private String serializeJsonOrNull(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            return null;
        }
    }

    private String serializeJsonOrEmpty(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            return "{}";
        }
    }

    private static String csvRow(Object... cols) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < cols.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(escapeCsv(cols[i]));
        }
        sb.append('\n');
        return sb.toString();
    }

    private static String escapeCsv(Object raw) {
        if (raw == null) {
            return "";
        }
        String text = String.valueOf(raw);
        if (text.contains(",") || text.contains("\"") || text.contains("\n") || text.contains("\r")) {
            return "\"" + text.replace("\"", "\"\"") + "\"";
        }
        return text;
    }
}
