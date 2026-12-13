/**
 * Plain-English messages for Google Sheets errors. Never includes the error's own text,
 * a setting's value or anything from the key file.
 */

export const SHEET_ERRORS = {
  badRequest: "Google didn't accept the request. Check GOOGLE_SHEET_TAB names a tab that exists in the sheet.",
  badKey: "Google didn't accept the service account's key. Check the key file is a current key for the service account.",
  notShared: "The service account isn't allowed to edit this sheet. Share the sheet with the service account's email address as an Editor.",
  notFound: "Google couldn't find the sheet. Check GOOGLE_SHEET_ID.",
  rateLimited: "Google is limiting requests right now. Wait a minute and try again.",
  googleDown: "Google Sheets had a problem.",
  unreachable: "Couldn't reach Google Sheets. Check the internet connection.",
  nothingWritten: "Nothing was added to the sheet.",
  maybeWritten: "The row may or may not have been added: check the sheet before trying again.",
} as const;

/** Thrown by the Google client when the key file can't be used (it's never read by our code). */
export class SheetKeyError extends Error {
  constructor() {
    super("The service account key couldn't be used.");
    this.name = "SheetKeyError";
  }
}

/** The HTTP status of a failed Google request, if there was a response. */
export function errorStatus(error: unknown): number | null {
  if (error === null || typeof error !== "object") return null;
  const e = error as { status?: unknown; response?: { status?: unknown } };
  const status = typeof e.response?.status === "number" ? e.response.status : e.status;
  return typeof status === "number" ? status : null;
}

/**
 * `whileAdding`: true if the error came while adding the row. Then a lost connection or a
 * Google server error means we can't be sure whether the row went in.
 */
export function describeSheetError(error: unknown, whileAdding: boolean): string {
  if (error instanceof SheetKeyError) return `${SHEET_ERRORS.badKey} ${SHEET_ERRORS.nothingWritten}`;
  const status = errorStatus(error);
  const reason =
    status === 400 ? SHEET_ERRORS.badRequest
    : status === 401 ? SHEET_ERRORS.badKey
    : status === 403 ? SHEET_ERRORS.notShared
    : status === 404 ? SHEET_ERRORS.notFound
    : status === 429 ? SHEET_ERRORS.rateLimited
    : status !== null && status >= 500 ? SHEET_ERRORS.googleDown
    : SHEET_ERRORS.unreachable;
  const uncertain = whileAdding && (status === null || status >= 500);
  return `${reason} ${uncertain ? SHEET_ERRORS.maybeWritten : SHEET_ERRORS.nothingWritten}`;
}
