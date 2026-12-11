import { defineConfig, devices } from "@playwright/test";

const url = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: url, ...devices["Desktop Chrome"] },
  webServer: {
    command: "node --experimental-strip-types scripts/e2e-preview.mjs",
    url: `${url}/api/health`,
  },
});
