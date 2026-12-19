import { defineConfig, devices } from '@playwright/test';

// Independent synthetic state; preserve the user's existing preview on 4173.
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: ['production-images.spec.ts'],
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4180' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'node --experimental-strip-types scripts/e2e-preview.mjs',
    env: { OBOROZUKI_PREVIEW_PORT: '4180', WRANGLER_WRITE_LOGS: 'false' },
    url: 'http://127.0.0.1:4180/api/health',
  },
});
