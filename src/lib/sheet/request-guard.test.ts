import { describe, expect, it } from "vitest";
import { checkSheetRequest, GUARD_PROBLEMS, MAX_BODY_BYTES } from "./request-guard";

const headers = (h: Record<string, string>) => new Headers(h);
const fromApp = { "content-type": "application/json", origin: "http://localhost:3000", host: "localhost:3000", "sec-fetch-site": "same-origin" };
const without = (name: string) => Object.fromEntries(Object.entries(fromApp).filter(([k]) => k !== name));

describe("checkSheetRequest", () => {
  it("accepts the Order Desk's own JSON request", () => {
    expect(checkSheetRequest(headers(fromApp))).toEqual({ ok: true });
    expect(checkSheetRequest(headers({ ...fromApp, "content-type": "application/json; charset=utf-8" }))).toEqual({ ok: true });
    // Sec-Fetch-Site isn't sent by every client; Origin still has to match.
    expect(checkSheetRequest(headers(without("sec-fetch-site")))).toEqual({ ok: true });
  });

  it("refuses a body that isn't JSON (a form or text post from another site)", () => {
    for (const type of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data", ""]) {
      expect(checkSheetRequest(headers({ ...fromApp, "content-type": type }))).toEqual({ ok: false, status: 415, problem: GUARD_PROBLEMS.notJson });
    }
  });

  it("refuses a request from another site", () => {
    const refused = { ok: false, status: 403, problem: GUARD_PROBLEMS.otherSite };
    expect(checkSheetRequest(headers({ ...fromApp, "sec-fetch-site": "cross-site" }))).toEqual(refused);
    expect(checkSheetRequest(headers({ ...fromApp, "sec-fetch-site": "same-site" }))).toEqual(refused);
    expect(checkSheetRequest(headers({ ...fromApp, origin: "https://evil.example" }))).toEqual(refused);
    expect(checkSheetRequest(headers({ ...fromApp, origin: "http://localhost:3001" }))).toEqual(refused);
    expect(checkSheetRequest(headers({ ...fromApp, origin: "null" }))).toEqual(refused);
    expect(checkSheetRequest(headers(without("origin")))).toEqual(refused);
  });

  it("refuses a large body", () => {
    expect(checkSheetRequest(headers({ ...fromApp, "content-length": String(MAX_BODY_BYTES + 1) }))).toEqual({
      ok: false,
      status: 413,
      problem: GUARD_PROBLEMS.tooLarge,
    });
  });
});
