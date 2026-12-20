import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const E2E_DIR = __dirname;
const FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT || 15173);

function resolveBrowserChannel() {
  if (process.env.E2E_BROWSER_CHANNEL) {
    return process.env.E2E_BROWSER_CHANNEL;
  }
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  if (fs.existsSync(chromePath)) {
    return 'chrome';
  }
  return 'msedge';
}

export default defineConfig({
  testDir: E2E_DIR,
  testMatch: /.*\.e2e\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  outputDir: path.join(E2E_DIR, 'test-results'),
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(E2E_DIR, 'playwright-report'), open: 'never' }],
  ],
  globalSetup: path.join(E2E_DIR, 'support', 'globalSetup.mjs'),
  globalTeardown: path.join(E2E_DIR, 'support', 'globalTeardown.mjs'),
  use: {
    baseURL: `http://127.0.0.1:${FRONTEND_PORT}`,
    channel: resolveBrowserChannel(),
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
