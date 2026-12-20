package com.codeatlas.service;

import com.codeatlas.client.python.PythonAnalysisClient;
import com.codeatlas.client.python.PythonServiceDtos.PythonAnalyzeRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonAnalyzeResponse;
import com.codeatlas.client.python.PythonServiceDtos.PythonSourceFilePayload;
import com.codeatlas.dto.AnalysisRunResponse;
import com.codeatlas.dto.ProjectResponse;
import com.codeatlas.dto.ProjectSummaryResponse;
import com.codeatlas.entity.AnalysisRunEntity;
import com.codeatlas.entity.ProjectEntity;
import com.codeatlas.exception.BadRequestException;
import com.codeatlas.exception.CodeAtlasException;
import com.codeatlas.exception.ResourceNotFoundException;
import com.codeatlas.exception.UnprocessableArchiveException;
import com.codeatlas.parser.java.JavaSourceParser;
import com.codeatlas.parser.java.model.GraphDocument;
import com.codeatlas.parser.java.model.ParseDiagnostic;
import com.codeatlas.parser.java.model.ParseDiagnostic.DiagnosticCategory;
import com.codeatlas.parser.java.model.ParseDiagnostic.JavaParseResult;
import com.codeatlas.repository.AnalysisRunRepository;
import com.codeatlas.repository.GraphEdgeRepository;
import com.codeatlas.repository.GraphNodeRepository;
import com.codeatlas.repository.ProjectRepository;
import com.codeatlas.security.WorkspaceManager;
import com.codeatlas.security.ZipSecurityValidator;
import com.codeatlas.security.ZipSecurityValidator.ExtractionResult;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Coordinates project lifecycle, secure ZIP extraction, JavaParser & Python FastAPI orchestration, and run history.
 */
@Service
public class ProjectService {

    private static final Logger log = LoggerFactory.getLogger(ProjectService.class);

    private final ProjectRepository projectRepository;
    private final AnalysisRunRepository runRepository;
    private final GraphNodeRepository nodeRepository;
    private final GraphEdgeRepository edgeRepository;
    private final WorkspaceManager workspaceManager;
    private final ZipSecurityValidator zipSecurityValidator;
    private final GraphSchemaValidator schemaValidator;
    private final GraphPersistenceService persistenceService;
    private final PythonAnalysisClient pythonAnalysisClient;
    private final ObjectMapper objectMapper;
    private final JavaSourceParser javaSourceParser = new JavaSourceParser();

    public ProjectService(
            ProjectRepository projectRepository,
            AnalysisRunRepository runRepository,
            GraphNodeRepository nodeRepository,
            GraphEdgeRepository edgeRepository,
            WorkspaceManager workspaceManager,
            ZipSecurityValidator zipSecurityValidator,
            GraphSchemaValidator schemaValidator,
            GraphPersistenceService persistenceService,
            PythonAnalysisClient pythonAnalysisClient,
            ObjectMapper objectMapper
    ) {
        this.projectRepository = projectRepository;
        this.runRepository = runRepository;
        this.nodeRepository = nodeRepository;
        this.edgeRepository = edgeRepository;
        this.workspaceManager = workspaceManager;
        this.zipSecurityValidator = zipSecurityValidator;
        this.schemaValidator = schemaValidator;
        this.persistenceService = persistenceService;
        this.pythonAnalysisClient = pythonAnalysisClient;
        this.objectMapper = objectMapper;
    }

    public ProjectResponse createProjectFromZip(MultipartFile file, String requestedName) {
        String projectId = "proj_" + shortUuid();
        String runId = "run_" + shortUuid();
        String safeName = sanitizeProjectName(requestedName, file != null ? file.getOriginalFilename() : null);

        Path workspace = null;
        boolean runRowCreated = false;
        try {
            workspace = workspaceManager.createIsolatedWorkspace();
            ExtractionResult extraction = zipSecurityValidator.validateAndExtract(file, workspace);

            Map<String, Object> langSummary = new LinkedHashMap<>();
            langSummary.put("java_files", extraction.javaFiles().size());
            langSummary.put("python_files", extraction.pythonFiles().size());
            langSummary.put(
                    "total_supported_files",
                    extraction.javaFiles().size() + extraction.pythonFiles().size()
            );

            String now = Instant.now().toString();
            projectRepository.insert(new ProjectEntity(
                    projectId,
                    safeName,
                    now,
                    toJson(langSummary),
                    "RUNNING"
            ));
            runRepository.insert(new AnalysisRunEntity(
                    runId,
                    projectId,
                    now,
                    null,
                    "RUNNING",
                    JavaSourceParser.SCHEMA_VERSION,
                    null
            ));
            runRowCreated = true;

            int totalParsedFiles = 0;
            int totalFailedFiles = 0;
            GraphDocument javaGraph = null;
            List<Map<String, Object>> combinedDiagnostics = new ArrayList<>();
            double javaParseMs = 0.0;

            if (!extraction.javaFiles().isEmpty()) {
                long javaStartNs = System.nanoTime();
                JavaParseResult javaResult = javaSourceParser.parseFiles(
                        extraction.workspaceRoot(),
                        extraction.javaFiles(),
                        projectId,
                        safeName,
                        "zip"
                );
                javaParseMs = (System.nanoTime() - javaStartNs) / 1_000_000.0;
                if (javaResult.parsedFileCount() == 0
                        && javaResult.failedFileCount() > 0
                        && extraction.pythonFiles().isEmpty()) {
                    throw new UnprocessableArchiveException(
                            "ALL_JAVA_FILES_MALFORMED",
                            "All discovered Java source files failed syntax parsing."
                    );
                }
                schemaValidator.validateOrThrow(javaResult.graph());
                javaGraph = javaResult.graph();
                totalParsedFiles += javaResult.parsedFileCount();
                totalFailedFiles += javaResult.failedFileCount();
                combinedDiagnostics.addAll(toJavaWarningMaps(javaResult.diagnostics()));
            }

            List<PythonSourceFilePayload> pythonPayloads = readPythonPayloads(
                    extraction.workspaceRoot(), extraction.pythonFiles());

            PythonAnalyzeRequest analyzeRequest = new PythonAnalyzeRequest(
                    JavaSourceParser.SCHEMA_VERSION,
                    projectId,
                    safeName,
                    runId,
                    pythonPayloads,
                    javaGraph,
                    "depends_on"
            );

            long pyRpcStartNs = System.nanoTime();
            PythonAnalyzeResponse pythonResponse = pythonAnalysisClient.analyze(analyzeRequest);
            double pythonAnalyzeRpcMs = (System.nanoTime() - pyRpcStartNs) / 1_000_000.0;
            schemaValidator.validateOrThrow(pythonResponse.graph());

            totalParsedFiles += intFromMap(pythonResponse.diagnostics(), "parsed_python_files");
            totalFailedFiles += intFromMap(pythonResponse.diagnostics(), "failed_python_files");
            combinedDiagnostics.addAll(extractPythonWarnings(pythonResponse.diagnostics()));

            long persistStartNs = System.nanoTime();
            persistenceService.saveAnalysisResult(
                    projectId,
                    runId,
                    pythonResponse.graph(),
                    combinedDiagnostics,
                    pythonResponse.summary(),
                    pythonResponse.cycles(),
                    pythonResponse.nodeMetrics(),
                    pythonResponse.caveat(),
                    totalParsedFiles,
                    totalFailedFiles
            );
            double persistenceMs = (System.nanoTime() - persistStartNs) / 1_000_000.0;

            log.info(
                    "Completed analysis project_id={} run_id={} java_files={} python_files={} nodes={} edges={} cycles={}",
                    projectId,
                    runId,
                    extraction.javaFiles().size(),
                    extraction.pythonFiles().size(),
                    pythonResponse.graph().nodes().size(),
                    pythonResponse.graph().edges().size(),
                    pythonResponse.cycles().size()
            );
            log.info(
                    "Stage timings project_id={} run_id={} java_parse_ms={} python_analyze_rpc_ms={} persistence_ms={}",
                    projectId,
                    runId,
                    String.format(Locale.ROOT, "%.2f", javaParseMs),
                    String.format(Locale.ROOT, "%.2f", pythonAnalyzeRpcMs),
                    String.format(Locale.ROOT, "%.2f", persistenceMs)
            );

            return buildProjectResponse(projectId, combinedDiagnostics);
        } catch (CodeAtlasException ex) {
            if (runRowCreated) {
                markFailed(projectId, runId, ex.getMessage());
            }
            throw ex;
        } catch (IOException ex) {
            if (runRowCreated) {
                markFailed(projectId, runId, "I/O error during repository extraction or parsing.");
            }
            throw new BadRequestException("ARCHIVE_IO_ERROR", "Unable to read uploaded repository archive.");
        } catch (RuntimeException ex) {
            if (runRowCreated) {
                markFailed(projectId, runId, "Unexpected analysis failure.");
            }
            throw ex;
        } finally {
            workspaceManager.deleteQuietly(workspace);
        }
    }

    public Map<String, Object> listProjects(int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        long computedOffset = (long) safePage * safeSize;
        int offset = computedOffset > Integer.MAX_VALUE ? Integer.MAX_VALUE : (int) computedOffset;

        List<ProjectSummaryResponse> items = projectRepository.findAll(safeSize, offset).stream()
                .map(p -> new ProjectSummaryResponse(
                        p.id(),
                        p.name(),
                        p.createdAt(),
                        parseJsonMap(p.languageSummary()),
                        p.status()
                ))
                .toList();
        long total = projectRepository.countAll();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("items", items);
        response.put("page", safePage);
        response.put("size", safeSize);
        response.put("total_items", total);
        return response;
    }

    public ProjectResponse getProject(String projectId) {
        return buildProjectResponse(projectId, null);
    }

    public void deleteProject(String projectId) {
        boolean deleted = projectRepository.deleteById(projectId);
        if (!deleted) {
            throw new ResourceNotFoundException("Project not found: " + projectId);
        }
    }

    public List<AnalysisRunResponse> listRuns(String projectId) {
        if (projectRepository.findById(projectId).isEmpty()) {
            throw new ResourceNotFoundException("Project not found: " + projectId);
        }
        return runRepository.findByProjectId(projectId).stream()
                .map(ProjectService::toRunResponse)
                .toList();
    }

    public AnalysisRunResponse getRun(String projectId, String runId) {
        if (projectRepository.findById(projectId).isEmpty()) {
            throw new ResourceNotFoundException("Project not found: " + projectId);
        }
        AnalysisRunEntity run = runRepository.findByIdAndProjectId(runId, projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Analysis run not found: " + runId));
        return toRunResponse(run);
    }

    private ProjectResponse buildProjectResponse(String projectId, List<Map<String, Object>> inlineDiagnostics) {
        ProjectEntity project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project not found: " + projectId));
        AnalysisRunEntity latestRun = runRepository.findLatestByProjectId(projectId).orElse(null);

        Map<String, Object> summaryCounts = new LinkedHashMap<>();
        List<Map<String, Object>> warnings;
        if (latestRun != null) {
            summaryCounts.put("nodes", nodeRepository.countByRunId(latestRun.id()));
            summaryCounts.put("edges", edgeRepository.countByRunId(latestRun.id()));
            summaryCounts.put("cycles", persistenceService.getPersistedCycleCount(latestRun.id()));
            warnings = inlineDiagnostics != null
                    ? inlineDiagnostics
                    : persistenceService.getPersistedDiagnostics(latestRun.id());
        } else {
            summaryCounts.put("nodes", 0);
            summaryCounts.put("edges", 0);
            summaryCounts.put("cycles", 0);
            warnings = inlineDiagnostics != null ? inlineDiagnostics : List.of();
        }

        Map<String, Object> diagnosticsMap = new LinkedHashMap<>();
        diagnosticsMap.put("warnings", warnings);

        return new ProjectResponse(
                project.id(),
                latestRun != null ? latestRun.id() : null,
                project.name(),
                project.status(),
                project.createdAt(),
                parseJsonMap(project.languageSummary()),
                summaryCounts,
                latestRun != null ? toRunResponse(latestRun) : null,
                diagnosticsMap
        );
    }

    private List<PythonSourceFilePayload> readPythonPayloads(Path workspaceRoot, List<Path> pythonFiles)
            throws IOException {
        if (pythonFiles == null || pythonFiles.isEmpty()) {
            return List.of();
        }
        List<PythonSourceFilePayload> payloads = new ArrayList<>(pythonFiles.size());
        for (Path pyFile : pythonFiles) {
            String rel = workspaceRoot.relativize(pyFile).toString().replace('\\', '/');
            String content = Files.readString(pyFile, StandardCharsets.UTF_8);
            payloads.add(new PythonSourceFilePayload(rel, content));
        }
        return payloads;
    }

    private static List<Map<String, Object>> toJavaWarningMaps(List<ParseDiagnostic> diagnostics) {
        if (diagnostics == null || diagnostics.isEmpty()) {
            return List.of();
        }
        return diagnostics.stream()
                .filter(d -> d.category() == DiagnosticCategory.MALFORMED_FILE
                        || d.category() == DiagnosticCategory.UNRESOLVED_CALL)
                .map(d -> {
                    Map<String, Object> entry = new LinkedHashMap<>();
                    entry.put("category", d.category().name());
                    entry.put("file_path", d.filePath());
                    entry.put("line", d.line());
                    entry.put("message", d.message());
                    entry.put("language", "java");
                    return entry;
                })
                .toList();
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> extractPythonWarnings(Map<String, Object> pyDiagnostics) {
        if (pyDiagnostics == null) {
            return List.of();
        }
        Object rawWarnings = pyDiagnostics.get("warnings");
        if (!(rawWarnings instanceof List<?> items)) {
            return List.of();
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Object item : items) {
            if (item instanceof Map<?, ?> map) {
                Map<String, Object> copy = new LinkedHashMap<>();
                map.forEach((k, v) -> copy.put(String.valueOf(k), v));
                copy.putIfAbsent("language", "python");
                result.add(copy);
            }
        }
        return result;
    }

    private static int intFromMap(Map<String, Object> map, String key) {
        if (map == null) {
            return 0;
        }
        Object val = map.get(key);
        return val instanceof Number num ? num.intValue() : 0;
    }

    private void markFailed(String projectId, String runId, String errorSummary) {
        String now = Instant.now().toString();
        runRepository.updateCompletion(runId, now, "FAILED", errorSummary);
        projectRepository.updateStatus(projectId, "FAILED");
    }

    private static AnalysisRunResponse toRunResponse(AnalysisRunEntity run) {
        return new AnalysisRunResponse(
                run.id(),
                run.projectId(),
                run.startedAt(),
                run.finishedAt(),
                run.status(),
                run.schemaVersion(),
                run.errorSummary()
        );
    }

    private static String shortUuid() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private static String sanitizeProjectName(String requestedName, String originalFilename) {
        String candidate = requestedName;
        if (candidate == null || candidate.isBlank()) {
            if (originalFilename != null && !originalFilename.isBlank()) {
                String base = originalFilename.replace('\\', '/');
                int slash = base.lastIndexOf('/');
                if (slash >= 0) {
                    base = base.substring(slash + 1);
                }
                candidate = base.toLowerCase().endsWith(".zip")
                        ? base.substring(0, base.length() - 4)
                        : base;
            }
        }
        if (candidate == null || candidate.isBlank()) {
            return "codeatlas-project";
        }
        String sanitized = candidate.replaceAll("[^a-zA-Z0-9 ._-]", "_").trim();
        return sanitized.isEmpty() ? "codeatlas-project" : sanitized;
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (JsonProcessingException ex) {
            return "{}";
        }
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
}
