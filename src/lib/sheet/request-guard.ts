/**
 * Checks on a POST to /api/sheet before anything else is read, so a web page on another site
 * can't make a staff member's browser add a row (cross-site request forgery):
 *
 *   - the body must be JSON (a plain form or text post from another site is refused);
 *   - the request must come from this app's own address (the Origin header, which browsers
 *     always send on a POST, must match the Host it was sent to, and Sec-Fetch-Site, when
 *     present, must be same-origin);
 *   - the body must be small (an approval log for one order is a few kilobytes).
 *
 * Writing is also off unless SHEET_WRITE_ENABLED=true (see config.ts).
 */

export const MAX_BODY_BYTES = 64 * 1024;

export const GUARD_PROBLEMS = {
  notJson: "The request must be JSON.",
  otherSite: "Requests to add rows must come from the Order Desk itself.",
  tooLarge: "The request is too large.",
} as const;

export type GuardResult = { ok: true } | { ok: false; status: number; problem: string };

type Headers = { get(name: string): string | null };

export function checkSheetRequest(headers: Headers): GuardResult {
  const type = headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(type.trim())) return { ok: false, status: 415, problem: GUARD_PROBLEMS.notJson };

  const fetchSite = headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin") return { ok: false, status: 403, problem: GUARD_PROBLEMS.otherSite };

  const origin = headers.get("origin");
  const host = headers.get("host");
  let originHost: string | null = null;
  try {
    originHost = origin ? new URL(origin).host : null;
  } catch {
    originHost = null;
  }
  if (!originHost || !host || originHost.toLowerCase() !== host.toLowerCase()) {
    return { ok: false, status: 403, problem: GUARD_PROBLEMS.otherSite };
  }

  const length = Number(headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) return { ok: false, status: 413, problem: GUARD_PROBLEMS.tooLarge };
  return { ok: true };
}
