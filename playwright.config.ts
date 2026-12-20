import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig, devices } from '@playwright/test';

// Browser tests always use the throwaway crm_e2e database and their own
// server on port 3100, whatever the shell's own environment says.
const e2eEnv = parseEnv(readFileSync('.env.e2e', 'utf8')) as Record<string, string>;
Object.assign(process.env, e2eEnv);

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  // The dev server builds each page the first time it is opened. That has been
  // measured at 15 to 20 seconds for a new page while the tests are running,
  // so the waits are much longer than Playwright's defaults.
  timeout: 90_000,
  expect: { timeout: 30_000 },
  // Every test shares one database, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  outputDir: 'test-results',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Like the app itself, this server answers on this PC only.
    command: `pnpm exec next dev -H 127.0.0.1 -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
    // A build folder of its own, so this server can run beside `pnpm dev`.
    // It sits inside .next so git and lint already skip it.
    env: { ...(process.env as Record<string, string>), ...e2eEnv, NEXT_DIST_DIR: '.next/e2e' },
  },
});
