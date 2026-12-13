/**
 * Browser checks (Playwright). Run with `npm run test:e2e`.
 *
 * Starts its own dev server on port 3100 (never reuses one you have running, which may have
 * the Google Sheet set up), with its own build folder (.next-e2e) and with the Google Sheet
 * settings blanked, so a test can never write to a real sheet. global-setup.ts stops the run
 * if that server reports the sheet as set up.
 * The pages use Claude's recorded answers, so these checks never call the live API.
 * Each test gets a fresh browser profile, so approvals saved in one test (in localStorage)
 * don't leak into another, or into your own browser.
 */

import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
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
    command: `npx next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ORDER_DESK_DIST_DIR: ".next-e2e",
      // Set to empty so Next doesn't fill them in from .env.local.
      SHEET_WRITE_ENABLED: "",
      GOOGLE_SHEET_ID: "",
      GOOGLE_SHEET_TAB: "",
      GOOGLE_APPLICATION_CREDENTIALS: "",
    },
  },
});
