export const THEME_PRESET_STORAGE_KEY = 'codeatlas.themePreset';
export const CUSTOM_BG_STORAGE_KEY = 'codeatlas.customBgColor';
export const DEFAULT_THEME_ID = 'midnight-aurora';
export const DEFAULT_CUSTOM_BG = '#0B132B';

export const AURORA_ACCENTS = [
  { name: 'Electric Blue', hex: '#3B82F6' },
  { name: 'Aurora Purple', hex: '#8B5CF6' },
  { name: 'Cyan', hex: '#22D3EE' },
  { name: 'Pink', hex: '#EC4899' },
  { name: 'Green', hex: '#22C55E' },
  { name: 'Orange', hex: '#F59E0B' },
];

export const THEME_PRESETS = {
  'midnight-aurora': {
    id: 'midnight-aurora',
    name: 'Midnight Aurora',
    description: 'Deep navy with blue and purple aurora radial glow',
    swatches: ['#080D1A', '#3B82F6', '#8B5CF6', '#22D3EE'],
    vars: {
      '--bg-canvas': '#080D1A',
      '--bg-aurora-layer':
        'radial-gradient(ellipse 80% 50% at 18% 0%, rgba(59, 130, 246, 0.16), transparent 60%), radial-gradient(ellipse 70% 55% at 86% 12%, rgba(139, 92, 246, 0.16), transparent 60%), radial-gradient(ellipse 60% 45% at 50% 100%, rgba(34, 211, 238, 0.08), transparent 60%)',
      '--bg-sidebar': '#0D1426',
      '--bg-card': '#111A2E',
      '--bg-surface': '#16213B',
      '--bg-elevated': '#1D2B4C',
      '--bg-header': 'rgba(13, 20, 38, 0.88)',
      '--border-slate': '#223152',
      '--border-strong': '#334875',
      '--accent-primary': '#3B82F6',
      '--accent-primary-hover': '#2563EB',
      '--accent-secondary': '#8B5CF6',
      '--accent-cyan': '#22D3EE',
      '--accent-pink': '#EC4899',
      '--accent-green': '#22C55E',
      '--accent-warning': '#F59E0B',
      '--accent-critical': '#F43F5E',
      '--glow-primary': '0 0 18px rgba(59, 130, 246, 0.34)',
      '--glow-secondary': '0 0 18px rgba(139, 92, 246, 0.28)',
      '--text-primary': '#F1F5F9',
      '--text-secondary': '#CBD5E1',
      '--text-muted': '#94A3B8',
      '--text-dim': '#64748B',
      '--is-light': '0',
    },
  },
  'emerald-glow': {
    id: 'emerald-glow',
    name: 'Emerald Glow',
    description: 'Deep forest slate illuminated by emerald and cyan accents',
    swatches: ['#071512', '#22C55E', '#22D3EE', '#3B82F6'],
    vars: {
      '--bg-canvas': '#071512',
      '--bg-aurora-layer':
        'radial-gradient(ellipse 80% 50% at 15% 0%, rgba(34, 197, 94, 0.16), transparent 60%), radial-gradient(ellipse 70% 55% at 88% 15%, rgba(34, 211, 238, 0.14), transparent 60%)',
      '--bg-sidebar': '#0A1C18',
      '--bg-card': '#0F2520',
      '--bg-surface': '#14302A',
      '--bg-elevated': '#1A3D35',
      '--bg-header': 'rgba(10, 28, 24, 0.88)',
      '--border-slate': '#1D4037',
      '--border-strong': '#2C5E52',
      '--accent-primary': '#22C55E',
      '--accent-primary-hover': '#16A34A',
      '--accent-secondary': '#22D3EE',
      '--accent-cyan': '#22D3EE',
      '--accent-pink': '#EC4899',
      '--accent-green': '#22C55E',
      '--accent-warning': '#F59E0B',
      '--accent-critical': '#F43F5E',
      '--glow-primary': '0 0 18px rgba(34, 197, 94, 0.34)',
      '--glow-secondary': '0 0 18px rgba(34, 211, 238, 0.26)',
      '--text-primary': '#ECFDF5',
      '--text-secondary': '#CBE5DC',
      '--text-muted': '#8AB4A8',
      '--text-dim': '#5E857A',
      '--is-light': '0',
    },
  },
  'sunset-ember': {
    id: 'sunset-ember',
    name: 'Sunset Ember',
    description: 'Warm twilight indigo with orange ember and pink highlights',
    swatches: ['#140B18', '#F59E0B', '#EC4899', '#8B5CF6'],
    vars: {
      '--bg-canvas': '#140B18',
      '--bg-aurora-layer':
        'radial-gradient(ellipse 80% 50% at 18% 0%, rgba(245, 158, 11, 0.16), transparent 60%), radial-gradient(ellipse 70% 55% at 85% 15%, rgba(236, 72, 153, 0.16), transparent 60%)',
      '--bg-sidebar': '#1B0F22',
      '--bg-card': '#22142B',
      '--bg-surface': '#2B1936',
      '--bg-elevated': '#362144',
      '--bg-header': 'rgba(27, 15, 34, 0.88)',
      '--border-slate': '#3B234A',
      '--border-strong': '#56346C',
      '--accent-primary': '#F59E0B',
      '--accent-primary-hover': '#D97706',
      '--accent-secondary': '#EC4899',
      '--accent-cyan': '#22D3EE',
      '--accent-pink': '#EC4899',
      '--accent-green': '#22C55E',
      '--accent-warning': '#F59E0B',
      '--accent-critical': '#F43F5E',
      '--glow-primary': '0 0 18px rgba(245, 158, 11, 0.34)',
      '--glow-secondary': '0 0 18px rgba(236, 72, 153, 0.28)',
      '--text-primary': '#FDF4FF',
      '--text-secondary': '#E2D0EC',
      '--text-muted': '#B49BC4',
      '--text-dim': '#826A92',
      '--is-light': '0',
    },
  },
  'purple-neon': {
    id: 'purple-neon',
    name: 'Purple Neon',
    description: 'Deep ultraviolet space with electric purple and pink glow',
    swatches: ['#0C081B', '#8B5CF6', '#EC4899', '#22D3EE'],
    vars: {
      '--bg-canvas': '#0C081B',
      '--bg-aurora-layer':
        'radial-gradient(ellipse 80% 50% at 20% 0%, rgba(139, 92, 246, 0.22), transparent 60%), radial-gradient(ellipse 70% 55% at 85% 15%, rgba(236, 72, 153, 0.16), transparent 60%)',
      '--bg-sidebar': '#120D28',
      '--bg-card': '#171232',
      '--bg-surface': '#1F1842',
      '--bg-elevated': '#292056',
      '--bg-header': 'rgba(18, 13, 40, 0.88)',
      '--border-slate': '#2F255E',
      '--border-strong': '#47398C',
      '--accent-primary': '#8B5CF6',
      '--accent-primary-hover': '#7C3AED',
      '--accent-secondary': '#EC4899',
      '--accent-cyan': '#22D3EE',
      '--accent-pink': '#EC4899',
      '--accent-green': '#22C55E',
      '--accent-warning': '#F59E0B',
      '--accent-critical': '#F43F5E',
      '--glow-primary': '0 0 18px rgba(139, 92, 246, 0.36)',
      '--glow-secondary': '0 0 18px rgba(236, 72, 153, 0.28)',
      '--text-primary': '#F5F3FF',
      '--text-secondary': '#D7D0F0',
      '--text-muted': '#A69CC9',
      '--text-dim': '#776D9E',
      '--is-light': '0',
    },
  },
  'ocean-blue': {
    id: 'ocean-blue',
    name: 'Ocean Blue',
    description: 'Deep marine cobalt with crisp electric blue and cyan waves',
    swatches: ['#061322', '#3B82F6', '#22D3EE', '#22C55E'],
    vars: {
      '--bg-canvas': '#061322',
      '--bg-aurora-layer':
        'radial-gradient(ellipse 80% 50% at 15% 0%, rgba(59, 130, 246, 0.19), transparent 60%), radial-gradient(ellipse 70% 55% at 88% 12%, rgba(34, 211, 238, 0.15), transparent 60%)',
      '--bg-sidebar': '#0A1B2E',
      '--bg-card': '#0F223A',
      '--bg-surface': '#142C4A',
      '--bg-elevated': '#1B395E',
      '--bg-header': 'rgba(10, 27, 46, 0.88)',
      '--border-slate': '#1E3C61',
      '--border-strong': '#2E568A',
      '--accent-primary': '#3B82F6',
      '--accent-primary-hover': '#2563EB',
      '--accent-secondary': '#22D3EE',
      '--accent-cyan': '#22D3EE',
      '--accent-pink': '#EC4899',
      '--accent-green': '#22C55E',
      '--accent-warning': '#F59E0B',
      '--accent-critical': '#F43F5E',
      '--glow-primary': '0 0 18px rgba(59, 130, 246, 0.34)',
      '--glow-secondary': '0 0 18px rgba(34, 211, 238, 0.28)',
      '--text-primary': '#EFF6FF',
      '--text-secondary': '#C8DCF0',
      '--text-muted': '#8BB0D4',
      '--text-dim': '#5E84AA',
      '--is-light': '0',
    },
  },
};

export function normalizeHexColor(raw, fallback = DEFAULT_CUSTOM_BG) {
  if (!raw) return fallback;
  const trimmed = String(raw).trim();
  const sixMatch = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (sixMatch) return `#${sixMatch[1].toUpperCase()}`;
  const threeMatch = /^#?([0-9a-fA-F]{3})$/.exec(trimmed);
  if (threeMatch) {
    const [r, g, b] = threeMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex) {
  const norm = normalizeHexColor(hex, DEFAULT_CUSTOM_BG).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

function adjustHex(hex, delta) {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n) => clamp(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r + delta)}${toHex(g + delta)}${toHex(b + delta)}`;
}

export function isLightHex(hex) {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function buildCustomThemeVars(customHex) {
  const bg = normalizeHexColor(customHex, DEFAULT_CUSTOM_BG);
  const light = isLightHex(bg);
  const baseVars = THEME_PRESETS[DEFAULT_THEME_ID].vars;

  if (light) {
    return {
      ...baseVars,
      '--bg-canvas': bg,
      '--bg-aurora-layer':
        'radial-gradient(ellipse 80% 50% at 18% 0%, rgba(59, 130, 246, 0.1), transparent 60%), radial-gradient(ellipse 70% 55% at 86% 12%, rgba(139, 92, 246, 0.1), transparent 60%)',
      '--bg-sidebar': adjustHex(bg, 8),
      '--bg-card': '#FFFFFF',
      '--bg-surface': adjustHex(bg, -6),
      '--bg-elevated': adjustHex(bg, -14),
      '--bg-header': 'rgba(255, 255, 255, 0.88)',
      '--border-slate': adjustHex(bg, -24),
      '--border-strong': adjustHex(bg, -42),
      '--text-primary': '#0F172A',
      '--text-secondary': '#334155',
      '--text-muted': '#475569',
      '--text-dim': '#64748B',
      '--is-light': '1',
    };
  }

  return {
    ...baseVars,
    '--bg-canvas': bg,
    '--bg-aurora-layer':
      'radial-gradient(ellipse 80% 50% at 18% 0%, rgba(59, 130, 246, 0.16), transparent 60%), radial-gradient(ellipse 70% 55% at 86% 12%, rgba(139, 92, 246, 0.16), transparent 60%)',
    '--bg-sidebar': adjustHex(bg, 7),
    '--bg-card': adjustHex(bg, 13),
    '--bg-surface': adjustHex(bg, 21),
    '--bg-elevated': adjustHex(bg, 30),
    '--bg-header': adjustHex(bg, 9),
    '--border-slate': adjustHex(bg, 36),
    '--border-strong': adjustHex(bg, 56),
    '--is-light': '0',
  };
}

export function getSavedThemeConfig(storage = null) {
  const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
  let themeId = DEFAULT_THEME_ID;
  let customBg = DEFAULT_CUSTOM_BG;
  try {
    const rawId = store?.getItem(THEME_PRESET_STORAGE_KEY);
    if (rawId && (rawId === 'custom' || THEME_PRESETS[rawId])) {
      themeId = rawId;
    }
    const rawBg = store?.getItem(CUSTOM_BG_STORAGE_KEY);
    if (rawBg) {
      customBg = normalizeHexColor(rawBg, DEFAULT_CUSTOM_BG);
    }
  } catch {
    // Ignore storage access errors
  }
  return { themeId, customBg };
}

export function resolveThemeVars(themeId = DEFAULT_THEME_ID, customBg = DEFAULT_CUSTOM_BG) {
  if (themeId === 'custom') {
    return buildCustomThemeVars(customBg);
  }
  return (THEME_PRESETS[themeId] || THEME_PRESETS[DEFAULT_THEME_ID]).vars;
}

export function applyTheme({ themeId = DEFAULT_THEME_ID, customBg = DEFAULT_CUSTOM_BG, persist = true } = {}) {
  const validId = themeId === 'custom' || THEME_PRESETS[themeId] ? themeId : DEFAULT_THEME_ID;
  const normalizedBg = normalizeHexColor(customBg, DEFAULT_CUSTOM_BG);
  const vars = resolveThemeVars(validId, normalizedBg);

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset.theme = validId;
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && vars['--bg-canvas']) {
      meta.setAttribute('content', vars['--bg-canvas']);
    }
  }

  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_PRESET_STORAGE_KEY, validId);
      window.localStorage.setItem(CUSTOM_BG_STORAGE_KEY, normalizedBg);
    } catch {
      // Ignore storage access errors
    }
  }

  return { themeId: validId, customBg: normalizedBg, vars };
}
