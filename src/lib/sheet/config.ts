/**
 * Google Sheet settings, from .env.local (server only):
 *   GOOGLE_SHEET_ID                  the spreadsheet's id (from its address)
 *   GOOGLE_SHEET_TAB                 the tab to write to (default "Orders")
 *   GOOGLE_APPLICATION_CREDENTIALS   path to the service account's key file, kept outside the project
 *
 * Only checks the settings are set and the key file exists. It never opens or reads the
 * key file, and never puts a setting's value in a message.
 */

import { isAbsolute, relative, resolve } from "node:path";

export const DEFAULT_SHEET_TAB = "Orders";

export type SheetSettings =
  | { configured: true; sheetId: string; tab: string; credentialsPath: string }
  | { configured: false; problem: string };

/** What GET /api/sheet tells the page. */
export interface SheetStatus {
  configured: boolean;
  /** Why not, e.g. "GOOGLE_SHEET_ID isn't set." */
  problem: string | null;
}

export const SETTINGS_PROBLEMS = {
  noSheetId: "GOOGLE_SHEET_ID isn't set.",
  noCredentials: "GOOGLE_APPLICATION_CREDENTIALS isn't set.",
  noKeyFile: "GOOGLE_APPLICATION_CREDENTIALS doesn't point to a file that exists.",
  keyInProject: "The service account key file must be kept outside the project folder, so it can't be committed by mistake.",
} as const;

function isInside(dir: string, path: string): boolean {
  const rel = relative(dir, path);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

/**
 * `fileExists` checks a path without opening it (the server passes fs.existsSync).
 * `projectDir` is the project folder (process.cwd() on the server).
 */
export function sheetSettings(
  env: Record<string, string | undefined>,
  fileExists: (path: string) => boolean,
  projectDir: string,
): SheetSettings {
  const sheetId = env.GOOGLE_SHEET_ID?.trim() ?? "";
  const credentials = env.GOOGLE_APPLICATION_CREDENTIALS?.trim() ?? "";
  if (!sheetId) return { configured: false, problem: SETTINGS_PROBLEMS.noSheetId };
  if (!credentials) return { configured: false, problem: SETTINGS_PROBLEMS.noCredentials };
  const credentialsPath = resolve(projectDir, credentials);
  if (isInside(resolve(projectDir), credentialsPath)) return { configured: false, problem: SETTINGS_PROBLEMS.keyInProject };
  if (!fileExists(credentialsPath)) return { configured: false, problem: SETTINGS_PROBLEMS.noKeyFile };
  const tab = env.GOOGLE_SHEET_TAB?.trim() || DEFAULT_SHEET_TAB;
  return { configured: true, sheetId, tab, credentialsPath };
}
