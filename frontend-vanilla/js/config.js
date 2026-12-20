export const MAX_CLIENT_UPLOAD_BYTES = 104857600; // 100 MB exact binary limit

export function getApiBaseUrl() {
  if (typeof window !== 'undefined') {
    if (window.CODEATLAS_API_BASE_URL) {
      return String(window.CODEATLAS_API_BASE_URL).replace(/\/+$/, '');
    }
    try {
      const saved = window.localStorage.getItem('codeatlas.apiBaseUrl');
      if (saved && /^https?:\/\//i.test(saved)) {
        return saved.replace(/\/+$/, '');
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }
  return 'http://localhost:8080';
}

export const API_CONFIG = {
  get baseUrl() {
    return getApiBaseUrl();
  },
  requestTimeoutMs: 30_000,
  uploadTimeoutMs: 120_000,
  maxUploadBytes: MAX_CLIENT_UPLOAD_BYTES,
};

export const THEME_SWATCHES = [
  { name: 'Midnight Navy Canvas', varName: '--bg-canvas', hex: '#080D1A' },
  { name: 'Aurora Sidebar Navy', varName: '--bg-sidebar', hex: '#0D1426' },
  { name: 'Card Surface Navy', varName: '--bg-card', hex: '#111A2E' },
  { name: 'Electric Blue', varName: '--accent-primary', hex: '#3B82F6' },
  { name: 'Aurora Purple', varName: '--accent-secondary', hex: '#8B5CF6' },
  { name: 'Cyan Highlight', varName: '--accent-cyan', hex: '#22D3EE' },
  { name: 'Vibrant Pink', varName: '--accent-pink', hex: '#EC4899' },
  { name: 'Emerald Green', varName: '--accent-green', hex: '#22C55E' },
  { name: 'Amber Orange', varName: '--accent-warning', hex: '#F59E0B' },
];
