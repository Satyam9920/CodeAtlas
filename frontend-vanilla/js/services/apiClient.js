import { API_CONFIG, MAX_CLIENT_UPLOAD_BYTES } from '../config.js';

export class ApiClientError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function validateZipFile(file, maxBytes = MAX_CLIENT_UPLOAD_BYTES) {
  if (!file) {
    return { valid: false, error: 'Please select a repository .zip archive first.' };
  }
  const name = (file.name || '').toLowerCase();
  if (!name.endsWith('.zip')) {
    return {
      valid: false,
      error: `Unsupported file "${file.name}". Only .zip archives are accepted.`,
    };
  }
  const size = Number(file.size ?? 0);
  if (size <= 0) {
    return {
      valid: false,
      error: 'The selected ZIP archive is empty (0 bytes).',
    };
  }
  if (size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    const sizeMb = (size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `Archive size (${sizeMb} MB) exceeds the ${limitMb} MB (${maxBytes.toLocaleString()} bytes) maximum upload limit.`,
    };
  }
  return { valid: true, error: null };
}

export function normalizeApiPayloadError(status, payload, fallbackMessage) {
  if (payload && typeof payload === 'object') {
    const code = payload.code || `HTTP_${status || 'ERROR'}`;
    const message =
      payload.message ||
      (typeof payload.detail === 'string' ? payload.detail : null) ||
      fallbackMessage ||
      `Request failed with status ${status}`;
    return new ApiClientError(status, code, message, payload.details ?? null);
  }
  if (status === 413) {
    return new ApiClientError(
      413,
      'PAYLOAD_TOO_LARGE',
      'Uploaded archive exceeds the server 100 MB ZIP size limit.'
    );
  }
  return new ApiClientError(
    status,
    `HTTP_${status || 'ERROR'}`,
    fallbackMessage || `Request failed with status ${status}`
  );
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val === undefined || val === null || val === '') return;
    if (Array.isArray(val)) {
      if (val.length > 0) qs.set(key, val.join(','));
    } else {
      qs.set(key, String(val));
    }
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

async function requestJson(path, options = {}, timeoutMs = API_CONFIG.requestTimeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const url = `${API_CONFIG.baseUrl}${path}`;

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });

    if (response.status === 204) {
      return null;
    }

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const body = isJson ? await response.json().catch(() => null) : await response.text().catch(() => '');

    if (!response.ok) {
      throw normalizeApiPayloadError(
        response.status,
        typeof body === 'object' ? body : null,
        typeof body === 'string' && body ? body : `HTTP ${response.status} (${response.statusText})`
      );
    }

    return body;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (err && err.name === 'AbortError') {
      throw new ApiClientError(0, 'REQUEST_TIMEOUT', `Request timed out after ${timeoutMs / 1000}s`);
    }
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      err?.message || 'Unable to reach CodeAtlas Java Gateway at ' + API_CONFIG.baseUrl
    );
  } finally {
    clearTimeout(timer);
  }
}

export function extractDownloadFilename(contentDisposition, fallback) {
  if (!contentDisposition) return fallback;
  const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(contentDisposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const plainMatch = /filename="?([^";\n]+)"?/i.exec(contentDisposition);
  if (plainMatch?.[1]) return plainMatch[1].trim();
  return fallback;
}

export const healthApi = {
  getHealth() {
    return requestJson('/health', { method: 'GET' }, 8000);
  },
};

export const projectsApi = {
  listProjects(page = 0, size = 100) {
    return requestJson(`/api/projects${buildQuery({ page, size })}`, { method: 'GET' });
  },

  getProject(projectId) {
    return requestJson(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'GET' });
  },

  listRuns(projectId) {
    return requestJson(`/api/projects/${encodeURIComponent(projectId)}/runs`, { method: 'GET' });
  },

  deleteProject(projectId) {
    return requestJson(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' });
  },

  // Uses XMLHttpRequest solely because standard fetch() does not emit upload progress events
  uploadProjectZip(file, projectName, onProgress) {
    const validation = validateZipFile(file);
    if (!validation.valid) {
      return Promise.reject(new ApiClientError(400, 'CLIENT_VALIDATION_ERROR', validation.error));
    }

    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      if (projectName && projectName.trim()) {
        formData.append('projectName', projectName.trim());
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_CONFIG.baseUrl}/api/projects`);
      xhr.timeout = API_CONFIG.uploadTimeoutMs;
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.upload.onprogress = (event) => {
        if (onProgress && event.lengthComputable && event.total > 0) {
          onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
        }
      };

      xhr.onload = () => {
        let parsed = null;
        try {
          parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          parsed = null;
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          if (onProgress) onProgress(100);
          resolve(parsed);
        } else {
          reject(
            normalizeApiPayloadError(
              xhr.status,
              parsed,
              `Upload failed with HTTP ${xhr.status}`
            )
          );
        }
      };

      xhr.onerror = () => {
        reject(
          new ApiClientError(
            0,
            'NETWORK_ERROR',
            `Upload failed: could not connect to Java Gateway at ${API_CONFIG.baseUrl}`
          )
        );
      };

      xhr.ontimeout = () => {
        reject(
          new ApiClientError(
            0,
            'UPLOAD_TIMEOUT',
            `Upload and analysis timed out after ${API_CONFIG.uploadTimeoutMs / 1000}s`
          )
        );
      };

      xhr.send(formData);
    });
  },
};

export const graphApi = {
  queryGraph(projectId, params = {}) {
    return requestJson(
      `/api/projects/${encodeURIComponent(projectId)}/graph${buildQuery(params)}`,
      { method: 'GET' }
    );
  },

  getNodeDetails(projectId, nodeId, runId) {
    return requestJson(
      `/api/projects/${encodeURIComponent(projectId)}/nodes${buildQuery({ nodeId, runId })}`,
      { method: 'GET' }
    );
  },
};

export const analysisApi = {
  getMetrics(projectId, params = {}) {
    return requestJson(
      `/api/projects/${encodeURIComponent(projectId)}/metrics${buildQuery(params)}`,
      { method: 'GET' }
    );
  },

  getImpact(projectId, params = {}) {
    return requestJson(
      `/api/projects/${encodeURIComponent(projectId)}/impact${buildQuery(params)}`,
      { method: 'GET' }
    );
  },

  getJsonReport(projectId, runId) {
    return requestJson(
      `/api/projects/${encodeURIComponent(projectId)}/report${buildQuery({ format: 'json', runId })}`,
      { method: 'GET' }
    );
  },

  async downloadReport(projectId, format, runId) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_CONFIG.requestTimeoutMs);
    const path = `/api/projects/${encodeURIComponent(projectId)}/report${buildQuery({ format, runId })}`;
    try {
      const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        throw normalizeApiPayloadError(
          response.status,
          errPayload,
          `Failed to download ${format.toUpperCase()} report`
        );
      }
      const blob = await response.blob();
      const filename = extractDownloadFilename(
        response.headers.get('content-disposition'),
        `codeatlas-report-${projectId}.${format}`
      );
      return { blob, filename };
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      if (err && err.name === 'AbortError') {
        throw new ApiClientError(0, 'REQUEST_TIMEOUT', 'Report download timed out');
      }
      throw new ApiClientError(0, 'NETWORK_ERROR', err?.message || 'Report download failed');
    } finally {
      clearTimeout(timer);
    }
  },
};
