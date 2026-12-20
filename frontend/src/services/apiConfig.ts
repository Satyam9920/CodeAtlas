const rawBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;

export const API_CONFIG = {
  baseUrl: (rawBaseUrl && rawBaseUrl.trim() ? rawBaseUrl.trim() : 'http://localhost:8080').replace(
    /\/+$/,
    '',
  ),
  requestTimeoutMs: 30_000,
  uploadTimeoutMs: 120_000,
} as const;
