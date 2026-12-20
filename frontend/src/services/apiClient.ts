import axios, { type AxiosError, type AxiosInstance } from 'axios';
import type {
  AnalysisRunResponse,
  ApiErrorResponse,
  GraphFilterParams,
  GraphQueryResponse,
  HealthResponse,
  ImpactQueryParams,
  ImpactResponse,
  JsonReportResponse,
  MetricsQueryParams,
  MetricsResponse,
  NodeDetailResponse,
  PaginatedProjectsResponse,
  ProjectResponse,
} from '@/types/api';
import { API_CONFIG } from './apiConfig';

/**
 * Normalized client-side error wrapping backend ApiErrorResponse or network/timeout failures.
 */
export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly timestamp: string;

  constructor(code: string, message: string, status: number, timestamp?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.timestamp = timestamp ?? new Date().toISOString();
  }
}

export function normalizeApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<Partial<ApiErrorResponse>>;
    if (axiosErr.code === 'ECONNABORTED') {
      return new ApiClientError(
        'REQUEST_TIMEOUT',
        'Request timed out while waiting for the CodeAtlas backend.',
        504,
      );
    }
    if (!axiosErr.response) {
      return new ApiClientError(
        'BACKEND_UNREACHABLE',
        'Unable to reach the CodeAtlas backend service. Verify Spring Boot is running.',
        0,
      );
    }
    const { status, data } = axiosErr.response;
    const errorCode =
      typeof data?.error_code === 'string' && data.error_code.trim()
        ? data.error_code
        : `HTTP_${status}`;
    const message =
      typeof data?.message === 'string' && data.message.trim()
        ? data.message
        : `Backend request failed with HTTP status ${status}.`;
    return new ApiClientError(errorCode, message, status, data?.timestamp);
  }
  if (error instanceof Error) {
    return new ApiClientError('CLIENT_ERROR', error.message, 0);
  }
  return new ApiClientError('UNKNOWN_ERROR', 'An unexpected error occurred.', 0);
}

export const httpClient: AxiosInstance = axios.create({
  baseURL: API_CONFIG.baseUrl,
  timeout: API_CONFIG.requestTimeoutMs,
  headers: {
    Accept: 'application/json',
  },
});

httpClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(normalizeApiError(error)),
);

export const healthApi = {
  async getHealth(signal?: AbortSignal): Promise<HealthResponse> {
    const res = await httpClient.get<HealthResponse>('/health', { signal });
    return res.data;
  },
};

export const projectsApi = {
  async listProjects(page = 0, size = 20, signal?: AbortSignal): Promise<PaginatedProjectsResponse> {
    const res = await httpClient.get<PaginatedProjectsResponse>('/api/projects', {
      params: { page, size },
      signal,
    });
    return res.data;
  },

  async getProject(projectId: string, signal?: AbortSignal): Promise<ProjectResponse> {
    const res = await httpClient.get<ProjectResponse>(
      `/api/projects/${encodeURIComponent(projectId)}`,
      { signal },
    );
    return res.data;
  },

  async uploadProjectZip(
    file: File,
    projectName?: string,
    onProgress?: (percent: number) => void,
  ): Promise<ProjectResponse> {
    const formData = new FormData();
    formData.append('file', file);
    if (projectName && projectName.trim()) {
      formData.append('projectName', projectName.trim());
    }
    const res = await httpClient.post<ProjectResponse>('/api/projects', formData, {
      timeout: API_CONFIG.uploadTimeoutMs,
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      },
    });
    return res.data;
  },

  async deleteProject(projectId: string): Promise<void> {
    await httpClient.delete(`/api/projects/${encodeURIComponent(projectId)}`);
  },

  async listRuns(projectId: string, signal?: AbortSignal): Promise<AnalysisRunResponse[]> {
    const res = await httpClient.get<AnalysisRunResponse[]>(
      `/api/projects/${encodeURIComponent(projectId)}/runs`,
      { signal },
    );
    return res.data;
  },

  async getRun(
    projectId: string,
    runId: string,
    signal?: AbortSignal,
  ): Promise<AnalysisRunResponse> {
    const res = await httpClient.get<AnalysisRunResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/runs/${encodeURIComponent(runId)}`,
      { signal },
    );
    return res.data;
  },
};

export const graphApi = {
  async getGraph(
    projectId: string,
    filters: GraphFilterParams = {},
    signal?: AbortSignal,
  ): Promise<GraphQueryResponse> {
    const params: Record<string, string | number> = {};
    if (filters.runId) params.runId = filters.runId;
    if (filters.language) params.language = filters.language;
    if (filters.granularity) params.granularity = filters.granularity;
    if (filters.nodeKind?.length) params.nodeKind = filters.nodeKind.join(',');
    if (filters.edgeKind?.length) params.edgeKind = filters.edgeKind.join(',');
    if (filters.search) params.search = filters.search;
    if (filters.focusNodeId) params.focusNodeId = filters.focusNodeId;
    if (filters.depth !== undefined) params.depth = filters.depth;
    if (filters.limit !== undefined) params.limit = filters.limit;
    if (filters.offset !== undefined) params.offset = filters.offset;

    const res = await httpClient.get<GraphQueryResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/graph`,
      { params, signal },
    );
    return res.data;
  },

  async getNodeDetails(
    projectId: string,
    nodeId: string,
    runId?: string,
    signal?: AbortSignal,
  ): Promise<NodeDetailResponse> {
    const res = await httpClient.get<NodeDetailResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/nodes`,
      {
        params: { nodeId, ...(runId ? { runId } : {}) },
        signal,
      },
    );
    return res.data;
  },
};

export const analysisApi = {
  async getMetrics(
    projectId: string,
    params: MetricsQueryParams = {},
    signal?: AbortSignal,
  ): Promise<MetricsResponse> {
    const res = await httpClient.get<MetricsResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/metrics`,
      { params, signal },
    );
    return res.data;
  },

  async getImpact(
    projectId: string,
    params: ImpactQueryParams,
    signal?: AbortSignal,
  ): Promise<ImpactResponse> {
    const query: Record<string, string | number> = {
      nodeId: params.nodeId,
    };
    if (params.runId) query.runId = params.runId;
    if (params.maxHops !== undefined) query.maxHops = params.maxHops;
    if (params.edgeKinds?.length) query.edgeKinds = params.edgeKinds.join(',');

    const res = await httpClient.get<ImpactResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/impact`,
      { params: query, signal },
    );
    return res.data;
  },

  async getJsonReport(
    projectId: string,
    runId?: string,
    signal?: AbortSignal,
  ): Promise<JsonReportResponse> {
    const res = await httpClient.get<JsonReportResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/report`,
      {
        params: { format: 'json', ...(runId ? { runId } : {}) },
        signal,
      },
    );
    return res.data;
  },

  async downloadReport(
    projectId: string,
    format: 'json' | 'csv',
    runId?: string,
  ): Promise<{ blob: Blob; filename: string }> {
    try {
      const res = await httpClient.get<Blob>(
        `/api/projects/${encodeURIComponent(projectId)}/report`,
        {
          params: { format, ...(runId ? { runId } : {}) },
          responseType: 'blob',
        },
      );
      const disposition = res.headers['content-disposition'] as string | undefined;
      const match = disposition?.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] ?? `codeatlas-report-${projectId}.${format}`;
      return { blob: res.data, filename };
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text) as Partial<ApiErrorResponse>;
          throw new ApiClientError(
            parsed.error_code ?? `HTTP_${err.response.status}`,
            parsed.message ?? `Failed to export ${format.toUpperCase()} report.`,
            err.response.status,
            parsed.timestamp,
          );
        } catch (inner) {
          if (inner instanceof ApiClientError) throw inner;
        }
      }
      throw normalizeApiError(err);
    }
  },

  getReportDownloadUrl(projectId: string, format: 'json' | 'csv', runId?: string): string {
    const url = new URL(`${API_CONFIG.baseUrl}/api/projects/${encodeURIComponent(projectId)}/report`);
    url.searchParams.set('format', format);
    if (runId) url.searchParams.set('runId', runId);
    return url.toString();
  },
};
