/**
 * Stand-in for google-auth-library in unit tests (see vitest.config.mts). Unit tests must
 * never reach the real Google Sheet: they use a fake SheetClient. If a test ever builds the
 * real client, this throws and the test fails.
 */

export class GoogleAuth {
  constructor() {
    throw new Error("Unit tests must not use the real Google Sheets client. Use a fake SheetClient instead.");
  }
}
