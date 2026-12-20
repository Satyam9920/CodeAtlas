package com.codeatlas.client.python;

import com.codeatlas.client.python.PythonServiceDtos.PythonAnalyzeRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonAnalyzeResponse;
import com.codeatlas.client.python.PythonServiceDtos.PythonFilterRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonHealthResponse;
import com.codeatlas.client.python.PythonServiceDtos.PythonImpactRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonImpactResponse;
import com.codeatlas.client.python.PythonServiceDtos.PythonMetricsRequest;
import com.codeatlas.client.python.PythonServiceDtos.PythonMetricsResponse;
import com.codeatlas.config.CodeAtlasProperties;
import com.codeatlas.exception.BadGatewayException;
import com.codeatlas.exception.BadRequestException;
import com.codeatlas.exception.ConflictException;
import com.codeatlas.exception.GatewayTimeoutException;
import com.codeatlas.exception.ResourceNotFoundException;
import com.codeatlas.exception.UnprocessableArchiveException;
import com.codeatlas.parser.java.model.GraphDocument;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Typed HTTP client integrating Spring Boot with the internal FastAPI Python analysis service.
 */
@Component
public class PythonAnalysisClient {

    private static final Logger log = LoggerFactory.getLogger(PythonAnalysisClient.class);
    static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";

    private final RestClient analysisClient;
    private final RestClient healthClient;
    private final ObjectMapper objectMapper;

    @Autowired
    public PythonAnalysisClient(CodeAtlasProperties properties, ObjectMapper objectMapper) {
        this(
                buildClient(
                        properties.getPythonService().getBaseUrl(),
                        properties.getPythonService().getConnectTimeoutMs(),
                        properties.getPythonService().getReadTimeoutMs(),
                        properties.getPythonService().getInternalToken()
                ),
                buildClient(
                        properties.getPythonService().getBaseUrl(),
                        properties.getPythonService().getHealthTimeoutMs(),
                        properties.getPythonService().getHealthTimeoutMs(),
                        null
                ),
                objectMapper
        );
    }

    PythonAnalysisClient(RestClient analysisClient, RestClient healthClient, ObjectMapper objectMapper) {
        this.analysisClient = analysisClient;
        this.healthClient = healthClient;
        this.objectMapper = objectMapper;
    }

    public String checkHealthStatus() {
        try {
            PythonHealthResponse response = healthClient.get()
                    .uri("/health")
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(PythonHealthResponse.class);
            if (response != null && "UP".equalsIgnoreCase(response.status())) {
                return "UP";
            }
            return "DOWN";
        } catch (Exception ex) {
            log.debug("Python service health probe failed: {}", ex.getMessage());
            return "DOWN";
        }
    }

    public PythonAnalyzeResponse analyze(PythonAnalyzeRequest request) {
        if (request == null || request.projectId() == null || request.projectId().isBlank()) {
            throw new BadRequestException("INVALID_ANALYSIS_REQUEST", "Project ID is required for Python analysis.");
        }
        long startNanos = System.nanoTime();
        PythonAnalyzeResponse response = postJson("/internal/analyze", request, PythonAnalyzeResponse.class);
        validateAnalyzeResponse(response);
        long elapsedMs = (System.nanoTime() - startNanos) / 1_000_000L;
        log.info(
                "Python /internal/analyze completed project_id={} run_id={} nodes={} edges={} cycles={} duration_ms={}",
                request.projectId(),
                request.runId(),
                response.graph().nodes().size(),
                response.graph().edges().size(),
                response.cycles().size(),
                elapsedMs
        );
        return response;
    }

    public PythonMetricsResponse computeMetrics(PythonMetricsRequest request) {
        if (request == null || request.graph() == null) {
            throw new BadRequestException("INVALID_METRICS_REQUEST", "Graph payload is required for metrics.");
        }
        PythonMetricsResponse response = postJson("/internal/metrics", request, PythonMetricsResponse.class);
        if (response == null || response.summary() == null || response.cycles() == null || response.nodeMetrics() == null) {
            throw new BadGatewayException(
                    "INVALID_PYTHON_RESPONSE",
                    "Python analysis service returned an incomplete metrics payload."
            );
        }
        return response;
    }

    public PythonImpactResponse analyzeImpact(PythonImpactRequest request) {
        if (request == null || request.graph() == null || request.targetNodeId() == null || request.targetNodeId().isBlank()) {
            throw new BadRequestException("INVALID_IMPACT_REQUEST", "Graph and targetNodeId are required for impact analysis.");
        }
        PythonImpactResponse response = postJson("/internal/impact", request, PythonImpactResponse.class);
        if (response == null
                || response.targetNode() == null
                || response.totalImpactedNodes() == null
                || response.potentialImpactSet() == null) {
            throw new BadGatewayException(
                    "INVALID_PYTHON_RESPONSE",
                    "Python analysis service returned an incomplete impact payload."
            );
        }
        return response;
    }

    public GraphDocument filterGraph(PythonFilterRequest request) {
        if (request == null || request.graph() == null) {
            throw new BadRequestException("INVALID_FILTER_REQUEST", "Graph payload is required for filtering.");
        }
        GraphDocument response = postJson("/internal/filter", request, GraphDocument.class);
        if (response == null || response.nodes() == null || response.edges() == null) {
            throw new BadGatewayException(
                    "INVALID_PYTHON_RESPONSE",
                    "Python analysis service returned an incomplete filtered graph payload."
            );
        }
        return response;
    }

    private <T> T postJson(String uri, Object requestBody, Class<T> responseType) {
        try {
            String rawJson = analysisClient.post()
                    .uri(uri)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(requestBody)
                    .retrieve()
                    .body(String.class);

            if (rawJson == null || rawJson.isBlank()) {
                throw new BadGatewayException(
                        "INVALID_PYTHON_RESPONSE",
                        "Python analysis service returned an empty response."
                );
            }
            return objectMapper.readValue(rawJson, responseType);
        } catch (BadGatewayException | GatewayTimeoutException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            throw mapHttpError(uri, ex);
        } catch (ResourceAccessException ex) {
            if (isTimeoutException(ex)) {
                log.warn("Python service timeout calling {}", uri);
                throw new GatewayTimeoutException(
                        "PYTHON_SERVICE_TIMEOUT",
                        "Python analysis service timed out while processing the request."
                );
            }
            log.warn("Python service unavailable calling {}: {}", uri, ex.getMessage());
            throw new BadGatewayException(
                    "PYTHON_SERVICE_UNAVAILABLE",
                    "Python analysis service is currently unavailable."
            );
        } catch (JsonProcessingException ex) {
            log.warn("Invalid JSON from Python service on {}: {}", uri, ex.getOriginalMessage());
            throw new BadGatewayException(
                    "INVALID_PYTHON_RESPONSE",
                    "Python analysis service returned malformed JSON."
            );
        } catch (RestClientException ex) {
            if (isTimeoutException(ex)) {
                log.warn("Python service timeout calling {}", uri);
                throw new GatewayTimeoutException(
                        "PYTHON_SERVICE_TIMEOUT",
                        "Python analysis service timed out while processing the request."
                );
            }
            if (isUnavailableException(ex)) {
                log.warn("Python service unavailable calling {}: {}", uri, ex.getMessage());
                throw new BadGatewayException(
                        "PYTHON_SERVICE_UNAVAILABLE",
                        "Python analysis service is currently unavailable."
                );
            }
            log.warn("Unexpected client failure calling Python service {}: {}", uri, ex.getMessage());
            throw new BadGatewayException(
                    "INVALID_PYTHON_RESPONSE",
                    "Python analysis service returned an unreadable response."
            );
        }
    }

    private void validateAnalyzeResponse(PythonAnalyzeResponse response) {
        if (response == null
                || response.graph() == null
                || response.graph().nodes() == null
                || response.graph().edges() == null
                || response.cycles() == null
                || response.nodeMetrics() == null
                || response.summary() == null) {
            throw new BadGatewayException(
                    "INVALID_PYTHON_RESPONSE",
                    "Python analysis service returned an incomplete analysis response."
            );
        }
    }

    private RuntimeException mapHttpError(String uri, RestClientResponseException ex) {
        int status = ex.getStatusCode().value();
        String detail = extractSanitizedDetail(ex.getResponseBodyAsString());
        log.warn("Python service returned HTTP {} on {}: {}", status, uri, detail);

        return switch (status) {
            case 400 -> new BadRequestException("PYTHON_BAD_REQUEST", detail);
            case 404 -> new ResourceNotFoundException(detail);
            case 409 -> new ConflictException("GRAPH_CONFLICT", detail);
            case 422 -> new UnprocessableArchiveException("PYTHON_ANALYSIS_REJECTED", detail);
            default -> new BadGatewayException(
                    "PYTHON_SERVICE_ERROR",
                    "Python analysis service failed with an internal error."
            );
        };
    }

    private String extractSanitizedDetail(String body) {
        if (body == null || body.isBlank()) {
            return "Python analysis service rejected the request.";
        }
        try {
            JsonNode root = objectMapper.readTree(body);
            JsonNode detailNode = root.get("detail");
            if (detailNode != null && detailNode.isTextual() && !detailNode.asText().isBlank()) {
                return sanitizeMessage(detailNode.asText());
            }
            if (detailNode != null && detailNode.isArray() && !detailNode.isEmpty()) {
                JsonNode first = detailNode.get(0);
                if (first.has("msg")) {
                    return sanitizeMessage(first.get("msg").asText());
                }
            }
        } catch (JsonProcessingException ignored) {
            // Fall through to generic message below so non-JSON upstream errors never leak raw HTML/traces
        }
        return "Python analysis service rejected the request.";
    }

    private static String sanitizeMessage(String message) {
        String cleaned = message.replaceAll("[\\r\\n]+", " ").trim();
        return cleaned.length() > 300 ? cleaned.substring(0, 300) : cleaned;
    }

    private static boolean isTimeoutException(Throwable ex) {
        Throwable cursor = ex;
        while (cursor != null) {
            if (cursor instanceof SocketTimeoutException || cursor instanceof HttpTimeoutException) {
                return true;
            }
            String msg = cursor.getMessage();
            if (cursor instanceof IOException && msg != null && msg.toLowerCase().contains("timed out")) {
                return true;
            }
            cursor = cursor.getCause();
        }
        return false;
    }

    private static boolean isUnavailableException(Throwable ex) {
        Throwable cursor = ex;
        while (cursor != null) {
            if (cursor instanceof ConnectException || cursor instanceof UnknownHostException) {
                return true;
            }
            cursor = cursor.getCause();
        }
        return false;
    }

    private static RestClient buildClient(
            String baseUrl,
            int connectTimeoutMs,
            int readTimeoutMs,
            String internalToken
    ) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(Math.max(100, connectTimeoutMs)));
        factory.setReadTimeout(Duration.ofMillis(Math.max(100, readTimeoutMs)));
        RestClient.Builder builder = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory);
        if (internalToken != null && !internalToken.isBlank()) {
            builder.defaultHeader(INTERNAL_TOKEN_HEADER, internalToken.trim());
        }
        return builder.build();
    }
}
