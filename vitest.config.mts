import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Unit tests never talk to Google: the real library is swapped for a stub that throws.
      "google-auth-library": fileURLToPath(new URL("./src/test/no-google-auth.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // No sheet settings in unit tests, whatever .env.local says.
    env: { SHEET_WRITE_ENABLED: "", GOOGLE_SHEET_ID: "", GOOGLE_SHEET_TAB: "", GOOGLE_APPLICATION_CREDENTIALS: "" },
  },
});
