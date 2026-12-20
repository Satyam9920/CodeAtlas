import { describe, expect, it, vi, afterEach } from 'vitest';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import { ApiClientError, analysisApi, httpClient, normalizeApiError } from '@/services/apiClient';

describe('apiClient error handling and downloads', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes timeout Axios errors to REQUEST_TIMEOUT', () => {
    const timeoutErr = new AxiosError('timeout of 45000ms exceeded', 'ECONNABORTED');
    const normalized = normalizeApiError(timeoutErr);

    expect(normalized).toBeInstanceOf(ApiClientError);
    expect(normalized.code).toBe('REQUEST_TIMEOUT');
    expect(normalized.status).toBe(504);
  });

  it('normalizes unreachable network errors to BACKEND_UNREACHABLE', () => {
    const netErr = new AxiosError('Network Error', 'ERR_NETWORK');
    const normalized = normalizeApiError(netErr);

    expect(normalized.code).toBe('BACKEND_UNREACHABLE');
    expect(normalized.status).toBe(0);
  });

  it('extracts backend ApiErrorResponse code and message on 4xx/5xx responses', () => {
    const err = new AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 404,
      statusText: 'Not Found',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: {
        error_code: 'PROJECT_NOT_FOUND',
        message: 'Project does not exist.',
        status: 404,
        timestamp: '2026-11-29T10:00:00Z',
      },
    });
    const normalized = normalizeApiError(err);

    expect(normalized.code).toBe('PROJECT_NOT_FOUND');
    expect(normalized.message).toBe('Project does not exist.');
    expect(normalized.status).toBe(404);
  });

  it('parses filename from Content-Disposition when downloading reports', async () => {
    const mockBlob = new Blob(['node_id,in_degree\na,1\n'], { type: 'text/csv' });
    vi.spyOn(httpClient, 'get').mockResolvedValueOnce({
      data: mockBlob,
      headers: { 'content-disposition': 'attachment; filename="custom-metrics.csv"' },
      status: 200,
      statusText: 'OK',
      config: { headers: new AxiosHeaders() },
    });

    const result = await analysisApi.downloadReport('proj-101', 'csv', 'run-201');
    expect(result.filename).toBe('custom-metrics.csv');
    expect(result.blob).toBe(mockBlob);
  });

  it('parses JSON error Blob responses thrown during downloadReport', async () => {
    const errorJsonBlob = new Blob(
      [JSON.stringify({ error_code: 'RUN_NOT_COMPLETED', message: 'Run is still pending.' })],
      { type: 'application/json' },
    );
    // Provide Blob.text() in case jsdom version lacks it
    if (!errorJsonBlob.text) {
      Object.defineProperty(errorJsonBlob, 'text', {
        value: async () =>
          JSON.stringify({ error_code: 'RUN_NOT_COMPLETED', message: 'Run is still pending.' }),
      });
    }
    const err = new axios.AxiosError('Bad Request', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 409,
      statusText: 'Conflict',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: errorJsonBlob,
    });
    vi.spyOn(httpClient, 'get').mockRejectedValueOnce(err);

    await expect(analysisApi.downloadReport('proj-101', 'json')).rejects.toMatchObject({
      code: 'RUN_NOT_COMPLETED',
      message: 'Run is still pending.',
      status: 409,
    });
  });
});
