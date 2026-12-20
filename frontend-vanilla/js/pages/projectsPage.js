import { MAX_CLIENT_UPLOAD_BYTES } from '../config.js';
import { projectsApi, validateZipFile } from '../services/apiClient.js';
import { store } from '../state/store.js';
import { escapeHtml } from '../utils/dom.js';
import { formatBytes, formatCount, formatTimestamp } from '../utils/formatters.js';
import { badge, icon, openModal, statusBadge, toast } from '../components/ui.js';

export async function mountProjectsPage(container) {
  let selectedFile = null;
  let projectNameInput = '';
  let uploading = false;
  let uploadPercent = 0;
  let uploadError = null;
  let searchQuery = '';
  let langFilter = 'all';
  let sortMode = 'newest';

  function handlePickedFile(file) {
    uploadError = null;
    if (!file) {
      selectedFile = null;
      render();
      return;
    }
    const validation = validateZipFile(file, MAX_CLIENT_UPLOAD_BYTES);
    if (!validation.valid) {
      selectedFile = null;
      uploadError = validation.error;
      toast.show(validation.error, 'error');
      render();
      return;
    }
    selectedFile = file;
    if (!projectNameInput) {
      projectNameInput = file.name.replace(/\.zip$/i, '');
    }
    render();
  }

  async function submitUpload(e) {
    e.preventDefault();
    if (!selectedFile || uploading) return;
    const validation = validateZipFile(selectedFile, MAX_CLIENT_UPLOAD_BYTES);
    if (!validation.valid) {
      uploadError = validation.error;
      render();
      return;
    }

    uploading = true;
    uploadPercent = 0;
    uploadError = null;
    renderProgressOnly();

    try {
      const response = await projectsApi.uploadProjectZip(selectedFile, projectNameInput, (pct) => {
        uploadPercent = pct;
        renderProgressOnly();
      });
      toast.show(`Repository "${response?.name || selectedFile.name}" analyzed successfully.`, 'success');
      selectedFile = null;
      projectNameInput = '';
      uploadPercent = 0;
      uploading = false;
      await store.handleProjectUploaded(response);
    } catch (err) {
      uploading = false;
      uploadError = err?.message || 'Repository upload failed.';
      toast.show(uploadError, 'error');
      render();
    }
  }

  function renderProgressOnly() {
    const btn = container.querySelector('#upload-submit-btn');
    const progWrap = container.querySelector('#upload-progress-wrap');
    const fill = container.querySelector('#upload-progress-fill');
    const pctText = container.querySelector('#upload-progress-pct');
    if (btn) {
      btn.disabled = uploading || !selectedFile;
      btn.textContent = uploading ? `Analyzing (${uploadPercent}%)...` : 'Upload & Analyze';
    }
    if (progWrap) progWrap.style.display = uploading ? 'block' : 'none';
    if (fill) fill.style.width = `${uploadPercent}%`;
    if (pctText) pctText.textContent = `${uploadPercent}%`;
  }

  function getFilteredProjects(projects) {
    const q = searchQuery.trim().toLowerCase();
    let list = projects.filter((p) => {
      if (q && !String(p.name || '').toLowerCase().includes(q) && !String(p.project_id || '').toLowerCase().includes(q)) {
        return false;
      }
      if (langFilter !== 'all') {
        const ls = p.language_summary || {};
        const count = Number(ls[langFilter] ?? ls[`${langFilter}_files`] ?? 0);
        if (count <= 0) return false;
      }
      return true;
    });

    list = list.slice().sort((a, b) => {
      if (sortMode === 'name') return String(a.name).localeCompare(String(b.name));
      if (sortMode === 'nodes') return Number(b.node_count ?? 0) - Number(a.node_count ?? 0);
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
    return list;
  }

  function render() {
    const { projects, activeProjectId, activeProject, runs, activeRunId } = store.state;
    const filtered = getFilteredProjects(projects);
    const warnings = activeProject?.diagnostics?.warnings || [];

    container.innerHTML = `
      <div class="page-stack">
        <div class="page-header">
          <div>
            <div class="page-eyebrow">Workspace &amp; Ingestion</div>
            <h1 class="page-title">Projects &amp; ZIP Upload</h1>
            <p class="page-subtitle">Upload Java and Python source repositories (.zip up to 100 MB) and manage persisted analysis runs.</p>
          </div>
        </div>

        <div class="grid-split-main">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Repository Directory (${filtered.length})</h2>
                <p class="card-description">Click a row to make it the active workspace project.</p>
              </div>
            </div>

            <div class="toolbar" style="margin-bottom:0.85rem">
              <div class="field" style="flex:1;min-width:170px">
                <label class="field-label" for="proj-search">Search</label>
                <input id="proj-search" class="input" type="search" value="${escapeHtml(searchQuery)}" placeholder="Filter by project name or ID..." />
              </div>
              <div class="field">
                <label class="field-label" for="proj-lang">Language</label>
                <select id="proj-lang" class="select">
                  <option value="all" ${langFilter === 'all' ? 'selected' : ''}>All Languages</option>
                  <option value="java" ${langFilter === 'java' ? 'selected' : ''}>Java</option>
                  <option value="python" ${langFilter === 'python' ? 'selected' : ''}>Python</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label" for="proj-sort">Sort</label>
                <select id="proj-sort" class="select">
                  <option value="newest" ${sortMode === 'newest' ? 'selected' : ''}>Newest First</option>
                  <option value="name" ${sortMode === 'name' ? 'selected' : ''}>Name A–Z</option>
                  <option value="nodes" ${sortMode === 'nodes' ? 'selected' : ''}>Most Nodes</option>
                </select>
              </div>
            </div>

            ${
              filtered.length
                ? `
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Project</th>
                      <th>Status</th>
                      <th>Languages</th>
                      <th>Created</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered
                      .map(
                        (p) => `
                      <tr class="${p.project_id === activeProjectId ? 'is-selected' : ''}" data-row-proj="${escapeHtml(p.project_id)}" style="cursor:pointer">
                        <td>
                          <div style="font-weight:600;color:var(--text-primary)">${escapeHtml(p.name)}</div>
                          <div class="font-mono" style="font-size:0.72rem;color:var(--text-dim)">${escapeHtml(p.project_id)}</div>
                        </td>
                        <td>${statusBadge(p.status)}</td>
                        <td>${
                          Object.entries(p.language_summary || {})
                            .filter(([l, cnt]) => !l.startsWith('total_') && Number(cnt) > 0)
                            .map(([l, cnt]) => {
                              const label = l.replace(/_files$/i, '');
                              return badge(`${label.toUpperCase()} (${cnt})`, label === 'python' ? 'cyan' : 'blue');
                            })
                            .join(' ') || '—'
                        }</td>
                        <td>${escapeHtml(formatTimestamp(p.created_at))}</td>
                        <td>
                          <button type="button" class="btn btn-sm btn-danger" data-delete-proj="${escapeHtml(p.project_id)}" data-delete-name="${escapeHtml(p.name)}" aria-label="Delete ${escapeHtml(p.name)}">
                            ${icon('trash')}
                          </button>
                        </td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
                : `<p style="color:var(--text-muted);font-size:0.86rem">No matching repositories found. Upload a ZIP archive on the right.</p>`
            }
          </div>

          <div class="page-stack" style="gap:1rem">
            <form class="card" id="zip-upload-form">
              <div class="card-header">
                <div>
                  <h2 class="card-title">Upload Repository Archive</h2>
                  <p class="card-description">Max archive size: 100 MB (104,857,600 bytes) · .zip only</p>
                </div>
                ${badge('100 MB LIMIT', 'cyan')}
              </div>

              <div class="field" style="margin-bottom:0.85rem">
                <label class="field-label" for="upload-project-name">Project Name (Optional)</label>
                <input id="upload-project-name" class="input" type="text" value="${escapeHtml(projectNameInput)}" placeholder="e.g. order-service-mvp" />
              </div>

              <div class="dropzone" id="zip-dropzone" tabindex="0" role="button" aria-label="Select or drop a repository .zip archive">
                <input id="zip-file-input" type="file" accept=".zip,application/zip" class="sr-only" />
                <div style="font-weight:600;color:var(--text-primary);margin-bottom:0.3rem">
                  ${selectedFile ? escapeHtml(selectedFile.name) : 'Click to browse or drop a .zip archive'}
                </div>
                <div style="font-size:0.8rem;color:var(--text-muted)">
                  ${
                    selectedFile
                      ? `${formatBytes(selectedFile.size)} selected · ready to upload`
                      : 'Java (.java) & Python (.py) files will be parsed and persisted automatically'
                  }
                </div>
              </div>

              ${
                uploadError
                  ? `<div class="banner banner-error" id="upload-error-banner" style="margin-top:0.8rem">${escapeHtml(uploadError)}</div>`
                  : ''
              }

              <div id="upload-progress-wrap" style="display:${uploading ? 'block' : 'none'};margin-top:0.85rem">
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:0.3rem">
                  <span>Uploading &amp; Running Static Analysis...</span>
                  <span id="upload-progress-pct">${uploadPercent}%</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" id="upload-progress-fill" style="width:${uploadPercent}%"></div>
                </div>
              </div>

              <div style="display:flex;justify-content:flex-end;gap:0.5rem;margin-top:0.9rem">
                ${
                  selectedFile
                    ? `<button type="button" class="btn btn-sm" id="clear-file-btn">Clear</button>`
                    : ''
                }
                <button type="submit" class="btn btn-primary" id="upload-submit-btn" ${!selectedFile || uploading ? 'disabled' : ''}>
                  ${icon('upload')} Upload &amp; Analyze
                </button>
              </div>
            </form>

            ${
              activeProject
                ? `
              <div class="card">
                <div class="card-header">
                  <div>
                    <h2 class="card-title">Selected Project Details</h2>
                    <p class="card-description">${escapeHtml(activeProject.name)}</p>
                  </div>
                  ${statusBadge(activeProject.status)}
                </div>
                <div class="list-clean" style="margin-bottom:0.85rem">
                  <div class="kv-row"><span style="color:var(--text-muted)">Created</span><span>${escapeHtml(formatTimestamp(activeProject.created_at))}</span></div>
                  <div class="kv-row"><span style="color:var(--text-muted)">Nodes / Edges / Cycles</span><span class="font-mono">${formatCount(activeProject.summary_counts?.nodes)} / ${formatCount(activeProject.summary_counts?.edges)} / ${formatCount(activeProject.summary_counts?.cycles)}</span></div>
                </div>

                ${
                  warnings.length
                    ? `
                  <div class="banner banner-warning" style="margin-bottom:0.85rem">
                    <div>
                      <strong>Parser Diagnostic Warnings (${warnings.length})</strong>
                      <ul style="margin:0.35rem 0 0 1rem;padding:0;font-size:0.78rem">
                        ${warnings
                          .slice(0, 6)
                          .map((w) => {
                            const txt =
                              typeof w === 'string'
                                ? w
                                : `${w.message || w.code || 'Warning'}${w.file_path ? ` (${w.file_path})` : ''}`;
                            return `<li>${escapeHtml(txt)}</li>`;
                          })
                          .join('')}
                      </ul>
                    </div>
                  </div>`
                    : ''
                }

                <div class="field-label" style="margin-bottom:0.4rem">Analysis Run History (${runs.length})</div>
                ${
                  runs.length
                    ? `
                  <div class="list-clean">
                    ${runs
                      .map(
                        (r, idx) => `
                      <button
                        type="button"
                        class="kv-row btn-ghost"
                        data-select-run="${escapeHtml(r.run_id)}"
                        style="width:100%;padding:0.45rem 0.6rem;border-radius:6px;border:1px solid ${
                          r.run_id === activeRunId ? 'var(--accent-blue)' : 'var(--border-slate)'
                        }"
                      >
                        <span>Run #${runs.length - idx} · ${escapeHtml(formatTimestamp(r.started_at))}</span>
                        ${statusBadge(r.status)}
                      </button>
                    `
                      )
                      .join('')}
                  </div>`
                    : `<p style="font-size:0.8rem;color:var(--text-muted)">No recorded runs.</p>`
                }
              </div>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    // Event Bindings
    container.querySelector('#proj-search')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      render();
      const input = container.querySelector('#proj-search');
      if (input) {
        input.focus();
        input.setSelectionRange(searchQuery.length, searchQuery.length);
      }
    });
    container.querySelector('#proj-lang')?.addEventListener('change', (e) => {
      langFilter = e.target.value;
      render();
    });
    container.querySelector('#proj-sort')?.addEventListener('change', (e) => {
      sortMode = e.target.value;
      render();
    });

    container.querySelector('#upload-project-name')?.addEventListener('input', (e) => {
      projectNameInput = e.target.value;
    });

    const dropzone = container.querySelector('#zip-dropzone');
    const fileInput = container.querySelector('#zip-file-input');
    dropzone?.addEventListener('click', () => fileInput?.click());
    dropzone?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput?.click();
      }
    });
    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragging');
    });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragging');
      const file = e.dataTransfer?.files?.[0];
      if (file) handlePickedFile(file);
    });
    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handlePickedFile(file);
    });

    container.querySelector('#clear-file-btn')?.addEventListener('click', () => {
      selectedFile = null;
      uploadError = null;
      render();
    });

    container.querySelector('#zip-upload-form')?.addEventListener('submit', submitUpload);

    container.querySelectorAll('[data-row-proj]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-delete-proj]')) return;
        store.selectProject(row.getAttribute('data-row-proj'));
      });
    });

    container.querySelectorAll('[data-delete-proj]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-delete-proj');
        const name = btn.getAttribute('data-delete-name');
        openModal({
          title: 'Delete Repository',
          bodyHtml: `<p>Delete <strong>${escapeHtml(name)}</strong> and all its persisted graph nodes, edges, and analysis runs from SQLite? This action cannot be undone.</p>`,
          confirmLabel: 'Delete Permanently',
          confirmTone: 'danger',
          onConfirm: async () => {
            await projectsApi.deleteProject(id);
            toast.show(`Deleted repository "${name}".`, 'success');
            await store.handleProjectDeleted(id);
          },
        });
      });
    });

    container.querySelectorAll('[data-select-run]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setActiveRunId(btn.getAttribute('data-select-run'));
      });
    });
  }

  render();
  return store.subscribe(() => render());
}
