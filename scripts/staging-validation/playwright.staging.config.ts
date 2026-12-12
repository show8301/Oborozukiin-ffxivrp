import { defineConfig, devices } from "@playwright/test";

// Explicit opt-in only. Never included in ordinary local E2E or CI.
export default defineConfig({
  testDir: "../../tests/staging",
  workers: 1,
  retries: 0,
  timeout: 120_000,
  outputDir: "../../.wrangler/auth-profile/browser-output",
  reporter: [["line"], ["json", { outputFile: ".wrangler/auth-profile/browser-results.json" }]],
  use: { baseURL: "https://dev.oborozuki-in.net", ...devices["Desktop Chrome"], trace: "off", video: "off", screenshot: "off" },
});
