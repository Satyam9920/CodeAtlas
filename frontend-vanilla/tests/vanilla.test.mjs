import test from 'node:test';
import assert from 'node:assert/strict';

import { MAX_CLIENT_UPLOAD_BYTES } from '../js/config.js';
import {
  extractDownloadFilename,
  normalizeApiPayloadError,
  validateZipFile,
} from '../js/services/apiClient.js';
import { escapeHtml } from '../js/utils/dom.js';
import {
  formatBytes,
  formatCount,
  getEdgeKindGranularityMeta,
  truncateIdentifier,
} from '../js/utils/formatters.js';
import {
  LAYOUT_MODES,
  buildGroupedArchitectureModel,
  computeArchitectureLayout,
} from '../js/utils/architectureGraph.js';
import {
  SYSTEM_DFD_LEVEL0,
  SYSTEM_DFD_LEVEL1,
  SYSTEM_DFD_LEVEL2_MAP,
} from '../js/data/codeatlasDfdModel.js';
import { buildRepositoryDfdModels } from '../js/utils/repositoryDfdBuilder.js';
import {
  CUSTOM_BG_STORAGE_KEY,
  DEFAULT_THEME_ID,
  THEME_PRESETS,
  THEME_PRESET_STORAGE_KEY,
  buildCustomThemeVars,
  getSavedThemeConfig,
  isLightHex,
  normalizeHexColor,
  resolveThemeVars,
} from '../js/state/theme.js';

const MB = 1024 * 1024;

test('MAX_CLIENT_UPLOAD_BYTES matches exact 100 MB (104857600 bytes)', () => {
  assert.equal(MAX_CLIENT_UPLOAD_BYTES, 104857600);
});

test('validateZipFile accepts 20 MB, 50 MB, 95 MB, and exact 100 MB ZIP files', () => {
  for (const size of [20 * MB, 50 * MB, 95 * MB, 104857600]) {
    const res = validateZipFile({ name: `repo-${size}.zip`, size });
    assert.equal(res.valid, true, `Expected size ${size} to be accepted`);
    assert.equal(res.error, null);
  }
});

test('validateZipFile rejects 105 MB ZIP, empty 0-byte ZIP, and non-ZIP files', () => {
  const over = validateZipFile({ name: 'too-big.zip', size: 105 * MB });
  assert.equal(over.valid, false);
  assert.match(over.error, /100 MB/);

  const empty = validateZipFile({ name: 'empty.zip', size: 0 });
  assert.equal(empty.valid, false);
  assert.match(empty.error, /empty/i);

  const nonZip = validateZipFile({ name: 'archive.tar.gz', size: 2048 });
  assert.equal(nonZip.valid, false);
  assert.match(nonZip.error, /\.zip/i);
});

test('normalizeApiPayloadError handles 413 and structured API payloads', () => {
  const err413 = normalizeApiPayloadError(413, null, '');
  assert.equal(err413.status, 413);
  assert.equal(err413.code, 'PAYLOAD_TOO_LARGE');
  assert.match(err413.message, /100 MB/);

  const errStructured = normalizeApiPayloadError(400, {
    code: 'INVALID_ARCHIVE',
    message: 'ZipSlip path traversal blocked',
    details: ['../evil'],
  });
  assert.equal(errStructured.code, 'INVALID_ARCHIVE');
  assert.equal(errStructured.message, 'ZipSlip path traversal blocked');
  assert.deepEqual(errStructured.details, ['../evil']);
});

test('extractDownloadFilename parses Content-Disposition with fallback', () => {
  assert.equal(
    extractDownloadFilename('attachment; filename="demo-report.csv"', 'fallback.csv'),
    'demo-report.csv'
  );
  assert.equal(
    extractDownloadFilename("attachment; filename*=UTF-8''my%20report.json", 'fallback.json'),
    'my report.json'
  );
  assert.equal(extractDownloadFilename(null, 'codeatlas-report-1.json'), 'codeatlas-report-1.json');
});

test('escapeHtml and formatters sanitize and format values safely', () => {
  assert.equal(escapeHtml('<script>"test\'&</script>'), '&lt;script&gt;&quot;test&#39;&amp;&lt;/script&gt;');
  assert.equal(formatCount(1250), (1250).toLocaleString());
  assert.equal(formatCount(null), '—');
  assert.equal(formatBytes(1048576), '1.00 MB');
  assert.equal(truncateIdentifier('com.example.VeryLongClassNameHere', 16).startsWith('…'), true);
  assert.equal(getEdgeKindGranularityMeta('calls').tone, 'violet');
});

test('architectureGraph grouping, group collapse, and all 5 layouts compute valid coordinates', () => {
  const nodes = [
    { node_id: 'n1', label: 'OrderController', package_name: 'com.app.web', kind: 'class', language: 'java', file_path: 'src/web/OrderController.java' },
    { node_id: 'n2', label: 'OrderService', package_name: 'com.app.service', kind: 'class', language: 'java', file_path: 'src/service/OrderService.java' },
    { node_id: 'n3', label: 'OrderRepo', package_name: 'com.app.service', kind: 'interface', language: 'java', file_path: 'src/service/OrderRepo.java' },
    { node_id: 'n4', label: 'worker.py', kind: 'file', language: 'python', file_path: 'py/worker.py' },
  ];
  const edges = [
    { source_node_id: 'n1', target_node_id: 'n2', edge_kind: 'depends_on' },
    { source_node_id: 'n2', target_node_id: 'n3', edge_kind: 'calls' },
    { source_node_id: 'n4', target_node_id: 'n1', edge_kind: 'imports' },
  ];
  const cycleSet = new Set(['n2', 'n3']);

  const expandedModel = buildGroupedArchitectureModel({
    nodes,
    edges,
    cycleNodeIds: cycleSet,
    groupingMode: 'auto',
    collapsedGroupIds: new Set(),
  });
  assert.equal(expandedModel.visibleNodes.length, 4);
  assert.ok(expandedModel.groups.length >= 2);

  for (const mode of LAYOUT_MODES) {
    const layout = computeArchitectureLayout({
      groups: expandedModel.groups,
      visibleNodes: expandedModel.visibleNodes,
      visibleEdges: expandedModel.visibleEdges,
      layoutMode: mode.id,
    });
    assert.equal(layout.positions.size, expandedModel.visibleNodes.length);
    for (const pos of layout.positions.values()) {
      assert.equal(Number.isFinite(pos.x), true);
      assert.equal(Number.isFinite(pos.y), true);
    }
  }

  const collapsedModel = buildGroupedArchitectureModel({
    nodes,
    edges,
    cycleNodeIds: cycleSet,
    groupingMode: 'package',
    collapsedGroupIds: new Set(['pkg:com.app.service']),
  });
  const summaryNode = collapsedModel.visibleNodes.find((n) => n.isCollapsedGroup);
  assert.ok(summaryNode);
  assert.equal(summaryNode.memberCount, 2);
});

test('CodeAtlas System DFD and Repository DFD Builder preserve flow provenance classification', () => {
  assert.equal(SYSTEM_DFD_LEVEL0.nodes.length >= 3, true);
  assert.equal(SYSTEM_DFD_LEVEL1.nodes.some((n) => n.id === 'D2' && n.kind === 'datastore'), true);
  assert.ok(SYSTEM_DFD_LEVEL2_MAP.P1);
  assert.ok(SYSTEM_DFD_LEVEL2_MAP.P2);

  const repoDfd = buildRepositoryDfdModels({
    projectName: 'demo-repo',
    nodes: [
      { node_id: 'a', label: 'api.py', kind: 'file', language: 'python', file_path: 'api/api.py' },
      { node_id: 'b', label: 'store.py', kind: 'file', language: 'python', file_path: 'db/store.py' },
      { node_id: 'c', label: 'orphan.py', kind: 'file', language: 'python', file_path: 'misc/orphan.py' },
    ],
    edges: [
      { source_node_id: 'a', target_node_id: 'b', edge_kind: 'imports' },
    ],
  });

  assert.equal(repoDfd.level1.flows.some((f) => f.confidence === 'confirmed'), true);
  assert.equal(repoDfd.level0.flows.some((f) => f.confidence === 'unresolved'), true);
});

test('Midnight Aurora theme presets, custom colour normalization, and storage persistence work cleanly', () => {
  assert.equal(DEFAULT_THEME_ID, 'midnight-aurora');
  for (const id of ['midnight-aurora', 'emerald-glow', 'sunset-ember', 'purple-neon', 'ocean-blue']) {
    assert.ok(THEME_PRESETS[id], `Missing theme preset: ${id}`);
    const vars = resolveThemeVars(id);
    assert.ok(vars['--bg-canvas']);
    assert.ok(vars['--bg-sidebar']);
    assert.ok(vars['--bg-card']);
  }

  assert.equal(normalizeHexColor('abc'), '#AABBCC');
  assert.equal(normalizeHexColor('#3b82f6'), '#3B82F6');
  assert.equal(isLightHex('#EAF6FF'), true);
  assert.equal(isLightHex('#080D1A'), false);

  const customLight = buildCustomThemeVars('#E6F4FE');
  assert.equal(customLight['--is-light'], '1');
  assert.equal(customLight['--text-primary'], '#0F172A');

  const customDark = buildCustomThemeVars('#101935');
  assert.equal(customDark['--is-light'], '0');
  assert.equal(customDark['--bg-canvas'], '#101935');

  const mockMap = new Map([
    [THEME_PRESET_STORAGE_KEY, 'purple-neon'],
    [CUSTOM_BG_STORAGE_KEY, '#142038'],
  ]);
  const loaded = getSavedThemeConfig({ getItem: (k) => mockMap.get(k) || null });
  assert.equal(loaded.themeId, 'purple-neon');
  assert.equal(loaded.customBg, '#142038');
});
