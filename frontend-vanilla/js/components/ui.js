import { escapeHtml } from '../utils/dom.js';

export function codeAtlasLogoSvg(size = 32) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="8" fill="#0D1426" stroke="#223152" stroke-width="1.6"/>
      <line x1="11" y1="12" x2="25" y2="11" stroke="#22D3EE" stroke-width="1.6" stroke-opacity="0.85"/>
      <line x1="11" y1="12" x2="18" y2="25" stroke="#3B82F6" stroke-width="1.6" stroke-opacity="0.9"/>
      <line x1="25" y1="11" x2="18" y2="25" stroke="#8B5CF6" stroke-width="1.6" stroke-opacity="0.9"/>
      <line x1="18" y1="17.5" x2="11" y2="12" stroke="#EC4899" stroke-width="1.2" stroke-opacity="0.75"/>
      <line x1="18" y1="17.5" x2="25" y2="11" stroke="#94A3B8" stroke-width="1.2" stroke-opacity="0.7"/>
      <line x1="18" y1="17.5" x2="18" y2="25" stroke="#94A3B8" stroke-width="1.2" stroke-opacity="0.7"/>
      <circle cx="11" cy="12" r="3.3" fill="#3B82F6" stroke="#0D1426" stroke-width="1.2"/>
      <circle cx="25" cy="11" r="3.3" fill="#22D3EE" stroke="#0D1426" stroke-width="1.2"/>
      <circle cx="18" cy="25" r="3.3" fill="#8B5CF6" stroke="#0D1426" stroke-width="1.2"/>
      <circle cx="18" cy="17.5" r="2.6" fill="#F1F5F9"/>
    </svg>
  `;
}

const ICONS = {
  overview:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>',
  projects:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  architecture:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="12" cy="18" r="3"/><line x1="8.5" y1="7.5" x2="15.5" y2="6.5"/><line x1="7.5" y1="8.5" x2="10.5" y2="15.5"/><line x1="16.5" y1="8.5" x2="13.5" y2="15.5"/></svg>',
  dataFlow:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="6" height="5" rx="1"/><rect x="15" y="15" width="6" height="5" rx="1"/><rect x="15" y="4" width="6" height="5" rx="1"/><path d="M9 6.5h6"/><path d="M6 9v8.5h9"/></svg>',
  dependencies:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3"/><path d="m15 9 6-6"/></svg>',
  impact:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  metrics:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  reports:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  settings:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  refresh:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
  upload:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  menu:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
  chevronLeft:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  chevronRight:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  download:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  trash:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
};

export function icon(name) {
  return ICONS[name] || '';
}

export function badge(label, tone = 'neutral', withDot = false) {
  const cls =
    tone === 'blue'
      ? 'badge badge-blue'
      : tone === 'violet'
      ? 'badge badge-violet'
      : tone === 'cyan'
      ? 'badge badge-cyan'
      : tone === 'pink'
      ? 'badge badge-pink'
      : tone === 'green'
      ? 'badge badge-green'
      : tone === 'warning'
      ? 'badge badge-warning'
      : tone === 'critical'
      ? 'badge badge-critical'
      : 'badge';
  return `<span class="${cls}">${withDot ? '<span class="status-dot"></span>' : ''}${escapeHtml(label)}</span>`;
}

export function statusBadge(status) {
  const upper = String(status || 'UNKNOWN').toUpperCase();
  if (upper === 'COMPLETED' || upper === 'UP') return badge(upper, 'green', true);
  if (upper === 'ANALYZING' || upper === 'PENDING') return badge(upper, 'blue', true);
  if (upper === 'DEGRADED' || upper === 'WARNING') return badge(upper, 'warning', true);
  if (upper === 'FAILED' || upper === 'DOWN' || upper === 'OFFLINE') return badge(upper, 'critical', true);
  return badge(upper, 'neutral', true);
}

export function emptyState({ title, description, ctaLabel, ctaHref, ctaId }) {
  const ctaHtml = ctaLabel
    ? ctaHref
      ? `<a class="btn btn-primary" href="${escapeHtml(ctaHref)}">${escapeHtml(ctaLabel)}</a>`
      : `<button class="btn btn-primary" type="button" id="${escapeHtml(ctaId || 'empty-cta')}">${escapeHtml(ctaLabel)}</button>`
    : '';
  return `
    <div class="state-panel">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(description)}</p>
      ${ctaHtml}
    </div>
  `;
}

export function errorState({ title = 'Unable to load view data', message, retryId = 'retry-view-btn' }) {
  return `
    <div class="banner banner-error">
      <div>
        <strong>${escapeHtml(title)}</strong>
        <div style="margin-top:0.25rem">${escapeHtml(message)}</div>
      </div>
      ${retryId ? `<button class="btn btn-sm" type="button" id="${escapeHtml(retryId)}">Retry</button>` : ''}
    </div>
  `;
}

export function skeletonCards(count = 4) {
  return `
    <div class="grid-kpi">
      ${Array.from({ length: count })
        .map(
          () => `
        <div class="card kpi-card">
          <div class="skeleton" style="height:12px;width:45%"></div>
          <div class="skeleton" style="height:28px;width:65%;margin-top:6px"></div>
          <div class="skeleton" style="height:11px;width:80%;margin-top:4px"></div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

export function skeletonTable(rows = 5) {
  return `
    <div class="card">
      ${Array.from({ length: rows })
        .map(() => `<div class="skeleton" style="height:32px;margin-bottom:8px"></div>`)
        .join('')}
    </div>
  `;
}

export const toast = {
  show(message, type = 'info', durationMs = 4500) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const item = document.createElement('div');
    item.className = `toast toast-${type}`;
    item.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button type="button" class="btn btn-ghost btn-sm" aria-label="Dismiss notification" style="padding:0.1rem 0.35rem">×</button>
    `;
    const closeBtn = item.querySelector('button');
    const remove = () => item.remove();
    closeBtn.addEventListener('click', remove);
    root.appendChild(item);
    if (durationMs > 0) {
      setTimeout(remove, durationMs);
    }
  },
};

let activeModalCleanup = null;

export function closeModal() {
  if (activeModalCleanup) {
    activeModalCleanup();
    activeModalCleanup = null;
  }
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

export function openModal({ title, bodyHtml, confirmLabel = 'Confirm', confirmTone = 'primary', onConfirm }) {
  closeModal();
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem">
          <h3 id="modal-title" style="font-size:1.05rem">${escapeHtml(title)}</h3>
          <button type="button" class="btn btn-ghost btn-sm" data-modal-close aria-label="Close modal">×</button>
        </div>
        <div style="color:var(--text-secondary);font-size:0.88rem">${bodyHtml}</div>
        <div class="modal-actions">
          <button type="button" class="btn" data-modal-close>Cancel</button>
          <button type="button" class="btn ${confirmTone === 'danger' ? 'btn-danger' : 'btn-primary'}" id="modal-confirm-btn">${escapeHtml(confirmLabel)}</button>
        </div>
      </div>
    </div>
  `;

  const backdrop = root.querySelector('.modal-backdrop');
  const confirmBtn = root.querySelector('#modal-confirm-btn');
  const closeBtns = root.querySelectorAll('[data-modal-close]');

  const onKeyDown = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', onKeyDown);

  closeBtns.forEach((b) => b.addEventListener('click', closeModal));
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });

  confirmBtn.addEventListener('click', async () => {
    confirmBtn.disabled = true;
    try {
      await onConfirm?.();
      closeModal();
    } finally {
      confirmBtn.disabled = false;
    }
  });

  activeModalCleanup = () => {
    document.removeEventListener('keydown', onKeyDown);
  };
}
