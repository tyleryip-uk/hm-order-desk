/** Guards that unit tests can never reach the real Google Sheet. */

import { GoogleAuth } from "google-auth-library";
import { describe, expect, it } from "vitest";

describe("unit tests and the real Google Sheet", () => {
  it("google-auth-library is a stub that throws (vitest.config.mts)", () => {
    expect(() => new GoogleAuth()).toThrow(/must not use the real Google Sheets client/);
  });

  it("no sheet settings are set while tests run", () => {
    expect(process.env.SHEET_WRITE_ENABLED ?? "").toBe("");
    expect(process.env.GOOGLE_SHEET_ID ?? "").toBe("");
    expect(process.env.GOOGLE_APPLICATION_CREDENTIALS ?? "").toBe("");
  });
});
