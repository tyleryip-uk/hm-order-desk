/**
 * Runs once, after the test server has started and before any test: stops the whole run if
 * the server says the Google Sheet is set up, so no browser check can ever write to it.
 */

import type { FullConfig } from "@playwright/test";

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("No baseURL for the browser checks.");
  const res = await fetch(new URL("/api/sheet", baseURL));
  const status = (await res.json()) as { configured?: unknown };
  if (status.configured !== false) {
    throw new Error(
      "The test server reports the Google Sheet as set up. Browser checks must run with the GOOGLE_* settings unset, so they can never write to a real sheet. Stopping.",
    );
  }
}
