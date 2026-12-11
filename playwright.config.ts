/**
 * Browser checks (Playwright). Run with `npm run test:e2e`.
 *
 * Uses the dev server: an already-running one on port 3000 is reused, otherwise one is
 * started. The pages use Claude's recorded answers, so these checks never call the live API.
 * Each test gets a fresh browser profile, so approvals saved in one test (in localStorage)
 * don't leak into another, or into your own browser.
 */

import { defineConfig, devices } from "@playwright/test";

const PORT = 3000;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev",
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
