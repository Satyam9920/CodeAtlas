import { API_CONFIG, MAX_CLIENT_UPLOAD_BYTES, THEME_SWATCHES } from '../config.js';
import { store } from '../state/store.js';
import {
  DEFAULT_THEME_ID,
  THEME_PRESETS,
  applyTheme,
  getSavedThemeConfig,
  normalizeHexColor,
} from '../state/theme.js';
import { escapeHtml } from '../utils/dom.js';
import { formatBytes, formatTimestamp } from '../utils/formatters.js';
import { badge, icon, statusBadge, toast } from '../components/ui.js';

export async function mountSettingsPage(container) {
  let themeConfig = getSavedThemeConfig();

  function render() {
    const { health, checkingHealth, healthUnreachable, activeProjectId, activeRunId, projects } = store.state;
    const presetList = Object.values(THEME_PRESETS);

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">System Diagnostics &amp; Aurora Appearance</div>
            <h1 class="page-title">Settings &amp; Theme Customizer</h1>
            <p class="page-subtitle">Switch dashboard themes with live preview and persistent localStorage preferences, or inspect backend connectivity and workspace limits.</p>
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn-primary" id="probe-health-btn" ${checkingHealth ? 'disabled' : ''}>
              ${icon('refresh')} ${checkingHealth ? 'Probing...' : 'Probe Backend'}
            </button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Theme Selector (Live Preview &amp; Auto-Saved)</h2>
              <p class="card-description">Active theme: <strong>${escapeHtml(
                themeConfig.themeId === 'custom'
                  ? `Custom Background (${themeConfig.customBg})`
                  : THEME_PRESETS[themeConfig.themeId]?.name || 'Midnight Aurora'
              )}</strong> · Saved automatically to browser localStorage.</p>
            </div>
            <button type="button" class="btn btn-sm" id="reset-theme-btn">Reset to Midnight Aurora</button>
          </div>

          <div class="theme-grid" style="margin-bottom:1.1rem">
            ${presetList
              .map((preset) => {
                const isActive = themeConfig.themeId === preset.id;
                return `
                <button
                  type="button"
                  class="theme-option ${isActive ? 'is-active' : ''}"
                  data-theme-preset="${escapeHtml(preset.id)}"
                  aria-pressed="${isActive ? 'true' : 'false'}"
                >
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;width:100%">
                    <span style="font-weight:600;color:var(--text-primary)">${escapeHtml(preset.name)}</span>
                    ${isActive ? badge('ACTIVE', 'cyan') : ''}
                  </div>
                  <div style="font-size:0.78rem;color:var(--text-muted);line-height:1.35">${escapeHtml(preset.description)}</div>
                  <div class="theme-swatches-row">
                    ${preset.swatches.map((hex) => `<span class="theme-dot" style="background:${escapeHtml(hex)}"></span>`).join('')}
                  </div>
                </button>`;
              })
              .join('')}

            <div class="theme-option ${themeConfig.themeId === 'custom' ? 'is-active' : ''}" id="custom-theme-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;width:100%">
                <span style="font-weight:600;color:var(--text-primary)">Custom Background</span>
                ${themeConfig.themeId === 'custom' ? badge('ACTIVE', 'pink') : badge('PICKER', 'violet')}
              </div>
              <div style="font-size:0.78rem;color:var(--text-muted);line-height:1.35">Choose any custom base colour with automatic surface &amp; contrast adaptation.</div>
              <div style="display:flex;align-items:center;gap:0.55rem;margin-top:0.2rem">
                <input
                  type="color"
                  id="custom-bg-picker"
                  value="${escapeHtml(themeConfig.customBg)}"
                  aria-label="Custom background colour picker"
                  style="width:38px;height:32px;border:1px solid var(--border-slate);border-radius:6px;background:transparent;padding:2px;cursor:pointer"
                />
                <input
                  type="text"
                  id="custom-bg-hex"
                  class="input font-mono"
                  value="${escapeHtml(themeConfig.customBg)}"
                  maxlength="7"
                  aria-label="Custom background hex value"
                  style="flex:1;min-height:32px;padding:0.25rem 0.55rem;font-size:0.8rem"
                />
                <button type="button" class="btn btn-sm" id="apply-custom-theme-btn">Apply</button>
              </div>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Live Backend Health</h2>
                <p class="card-description">Real-time connectivity to Java Spring Boot and Python FastAPI services.</p>
              </div>
              ${statusBadge(healthUnreachable ? 'DOWN' : health?.status || 'UNKNOWN')}
            </div>
            <div class="list-clean">
              <div class="kv-row">
                <span style="color:var(--text-muted)">Gateway Base URL</span>
                <span class="font-mono">${escapeHtml(API_CONFIG.baseUrl)}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Spring Boot Service</span>
                <span>${health?.service ? escapeHtml(health.service) : '—'}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">SQLite Database</span>
                <span>${statusBadge(health?.database || 'UNKNOWN')}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Python FastAPI Engine</span>
                <span>${statusBadge(health?.python_service || 'UNKNOWN')}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Last Probe</span>
                <span>${escapeHtml(formatTimestamp(health?.timestamp))}</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Client &amp; Workspace Limits</h2>
                <p class="card-description">Verified transport timeouts and active workspace context.</p>
              </div>
              ${badge('Vanilla ES6+', 'cyan')}
            </div>
            <div class="list-clean">
              <div class="kv-row">
                <span style="color:var(--text-muted)">Max ZIP Upload Limit</span>
                <span class="font-mono">${formatBytes(MAX_CLIENT_UPLOAD_BYTES)} (${MAX_CLIENT_UPLOAD_BYTES.toLocaleString()} B)</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Standard Request Timeout</span>
                <span class="font-mono">${API_CONFIG.requestTimeoutMs / 1000}s</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Upload &amp; Analysis Timeout</span>
                <span class="font-mono">${API_CONFIG.uploadTimeoutMs / 1000}s</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Persisted Projects Count</span>
                <span class="font-mono">${projects.length}</span>
              </div>
              <div class="kv-row">
                <span style="color:var(--text-muted)">Active Project / Run</span>
                <span class="font-mono truncate" style="max-width:210px">${escapeHtml(activeProjectId || 'None')} / ${escapeHtml(activeRunId || '—')}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Typography System</h2>
              <p class="card-description">Modern developer font stack loaded via Google Fonts / CSS fallbacks.</p>
            </div>
          </div>
          <div class="grid-3">
            <div class="card card-compact" style="background:var(--bg-canvas)">
              <div class="field-label">Display Font</div>
              <div class="font-display" style="font-size:1.25rem;font-weight:700;margin-top:0.35rem">Space Grotesk</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">Headings, KPIs, Navigation headers</div>
            </div>
            <div class="card card-compact" style="background:var(--bg-canvas)">
              <div class="field-label">UI Body Font</div>
              <div style="font-size:1.25rem;font-weight:600;margin-top:0.35rem">Inter Sans</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">Tables, forms, metadata descriptions</div>
            </div>
            <div class="card card-compact" style="background:var(--bg-canvas)">
              <div class="field-label">Code &amp; Identifiers</div>
              <div class="font-mono" style="font-size:1.15rem;font-weight:500;margin-top:0.35rem">JetBrains Mono</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">File paths, IDs, edges, JSON payloads</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Midnight Aurora Colour Palette</h2>
              <p class="card-description">Coordinated electric blue, aurora purple, cyan, pink, green, and orange accent system.</p>
            </div>
          </div>
          <div class="swatch-grid">
            ${THEME_SWATCHES.map(
              (s) => `
              <div class="swatch-card">
                <div class="swatch-chip" style="background:${s.hex}"></div>
                <div>
                  <div style="font-weight:600;font-size:0.82rem;color:var(--text-primary)">${escapeHtml(s.name)}</div>
                  <div class="font-mono" style="font-size:0.72rem;color:var(--text-muted)">${escapeHtml(s.hex)}</div>
                </div>
              </div>
            `
            ).join('')}
          </div>
        </div>
      </div>
    `;

    container.querySelector('#probe-health-btn')?.addEventListener('click', async () => {
      await store.refreshHealth();
      if (store.state.healthUnreachable) {
        toast.show('Gateway probe failed — backend unreachable.', 'error');
      } else {
        toast.show(`Gateway status: ${store.state.health?.status || 'OK'}`, 'success');
      }
    });

    container.querySelectorAll('[data-theme-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextId = btn.getAttribute('data-theme-preset');
        themeConfig = applyTheme({ themeId: nextId, customBg: themeConfig.customBg, persist: true });
        toast.show(`Applied theme: ${THEME_PRESETS[nextId]?.name || nextId}`, 'success');
        render();
      });
    });

    container.querySelector('#reset-theme-btn')?.addEventListener('click', () => {
      themeConfig = applyTheme({ themeId: DEFAULT_THEME_ID, customBg: themeConfig.customBg, persist: true });
      toast.show('Reset theme to Midnight Aurora.', 'info');
      render();
    });

    const picker = container.querySelector('#custom-bg-picker');
    const hexInput = container.querySelector('#custom-bg-hex');

    picker?.addEventListener('input', (e) => {
      const hex = normalizeHexColor(e.target.value);
      if (hexInput) hexInput.value = hex;
      // Live preview before saving final choice cleanly on change or Apply
      themeConfig = applyTheme({ themeId: 'custom', customBg: hex, persist: true });
      container.querySelectorAll('[data-theme-preset]').forEach((el) => el.classList.remove('is-active'));
      container.querySelector('#custom-theme-card')?.classList.add('is-active');
    });

    container.querySelector('#apply-custom-theme-btn')?.addEventListener('click', () => {
      const hex = normalizeHexColor(hexInput?.value || picker?.value);
      themeConfig = applyTheme({ themeId: 'custom', customBg: hex, persist: true });
      toast.show(`Applied custom background colour ${hex}`, 'success');
      render();
    });
  }

  render();
  return store.subscribe(() => render());
}
