package com.codeatlas.client.python;

import com.codeatlas.parser.java.model.GraphDocument;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Map;

/**
 * Typed JSON contracts for communication with the internal FastAPI Python analysis service.
 */
public final class PythonServiceDtos {

    private PythonServiceDtos() {
    }

    public record PythonSourceFilePayload(
            @JsonProperty("file_path") String filePath,
            @JsonProperty("content") String content
    ) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PythonAnalyzeRequest(
            @JsonProperty("schema_version") String schemaVersion,
            @JsonProperty("project_id") String projectId,
            @JsonProperty("project_name") String projectName,
            @JsonProperty("run_id") String runId,
            @JsonProperty("python_files") List<PythonSourceFilePayload> pythonFiles,
            @JsonProperty("java_graph") GraphDocument javaGraph,
            @JsonProperty("edge_kind") String edgeKind
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PythonAnalyzeResponse(
            @JsonProperty("schema_version") String schemaVersion,
            @JsonProperty("project_id") String projectId,
            @JsonProperty("run_id") String runId,
            @JsonProperty("graph") GraphDocument graph,
            @JsonProperty("cycles") List<CycleRecord> cycles,
            @JsonProperty("node_metrics") List<NodeMetricRecord> nodeMetrics,
            @JsonProperty("summary") Map<String, Object> summary,
            @JsonProperty("diagnostics") Map<String, Object> diagnostics,
            @JsonProperty("caveat") String caveat
    ) {
    }

    public record PythonMetricsRequest(
            @JsonProperty("graph") GraphDocument graph,
            @JsonProperty("edge_kind") String edgeKind,
            @JsonProperty("node_kinds") List<String> nodeKinds
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PythonMetricsResponse(
            @JsonProperty("project_id") String projectId,
            @JsonProperty("analysis_edge_kind") String analysisEdgeKind,
            @JsonProperty("summary") Map<String, Object> summary,
            @JsonProperty("cycles") List<CycleRecord> cycles,
            @JsonProperty("node_metrics") List<NodeMetricRecord> nodeMetrics,
            @JsonProperty("caveat") String caveat
    ) {
    }

    public record PythonImpactRequest(
            @JsonProperty("graph") GraphDocument graph,
            @JsonProperty("target_node_id") String targetNodeId,
            @JsonProperty("max_hops") Integer maxHops,
            @JsonProperty("edge_kinds") List<String> edgeKinds
    ) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PythonFilterRequest(
            @JsonProperty("graph") GraphDocument graph,
            @JsonProperty("languages") List<String> languages,
            @JsonProperty("node_kinds") List<String> nodeKinds,
            @JsonProperty("edge_kinds") List<String> edgeKinds,
            @JsonProperty("file_path") String filePath,
            @JsonProperty("search") String search,
            @JsonProperty("focus_node_id") String focusNodeId,
            @JsonProperty("depth") Integer depth
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PythonImpactResponse(
            @JsonProperty("project_id") String projectId,
            @JsonProperty("label") String label,
            @JsonProperty("disclaimer") String disclaimer,
            @JsonProperty("target_node") Map<String, Object> targetNode,
            @JsonProperty("max_hops") Integer maxHops,
            @JsonProperty("edge_kinds_traversed") List<String> edgeKindsTraversed,
            @JsonProperty("total_impacted_nodes") Integer totalImpactedNodes,
            @JsonProperty("direct_impact_count") Integer directImpactCount,
            @JsonProperty("indirect_impact_count") Integer indirectImpactCount,
            @JsonProperty("potential_impact_set") List<ImpactedNodeRecord> potentialImpactSet
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CycleRecord(
            @JsonProperty("scc_id") String sccId,
            @JsonProperty("edge_kind") String edgeKind,
            @JsonProperty("members") List<String> members,
            @JsonProperty("cycle_path") List<String> cyclePath,
            @JsonProperty("is_self_loop") boolean isSelfLoop
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record NodeMetricRecord(
            @JsonProperty("node_id") String nodeId,
            @JsonProperty("name") String name,
            @JsonProperty("kind") String kind,
            @JsonProperty("language") String language,
            @JsonProperty("in_degree") int inDegree,
            @JsonProperty("out_degree") int outDegree,
            @JsonProperty("total_degree") int totalDegree,
            @JsonProperty("direct_dependencies_count") int directDependenciesCount,
            @JsonProperty("direct_dependents_count") int directDependentsCount,
            @JsonProperty("direct_dependencies") List<String> directDependencies,
            @JsonProperty("direct_dependents") List<String> directDependents,
            @JsonProperty("in_cycle") boolean inCycle,
            @JsonProperty("scc_id") String sccId
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record EvidenceStepRecord(
            @JsonProperty("from") String from,
            @JsonProperty("to") String to,
            @JsonProperty("kinds") List<String> kinds,
            @JsonProperty("evidence_file") String evidenceFile,
            @JsonProperty("evidence_line") Integer evidenceLine
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ImpactedNodeRecord(
            @JsonProperty("node_id") String nodeId,
            @JsonProperty("name") String name,
            @JsonProperty("kind") String kind,
            @JsonProperty("language") String language,
            @JsonProperty("file_path") String filePath,
            @JsonProperty("hop_distance") int hopDistance,
            @JsonProperty("impact_tier") String impactTier,
            @JsonProperty("path") List<String> path,
            @JsonProperty("evidence_steps") List<EvidenceStepRecord> evidenceSteps
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PythonHealthResponse(
            @JsonProperty("status") String status,
            @JsonProperty("service") String service,
            @JsonProperty("version") String version,
            @JsonProperty("python_version") String pythonVersion,
            @JsonProperty("networkx_version") String networkxVersion,
            @JsonProperty("schema_version") String schemaVersion
    ) {
    }
}
