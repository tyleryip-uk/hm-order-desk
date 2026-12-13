/**
 * The only place the Order Desk talks to Google Sheets. Server only: importing this from
 * browser code fails the build, so the service account never leaves the server.
 *
 * google-auth-library finds and reads the key file itself, from GOOGLE_APPLICATION_CREDENTIALS; our
 * code never opens it, logs it or puts it in a message. Rows are added with
 * valueInputOption RAW, so nothing a customer wrote is ever run as a formula.
 * Unit tests never import this file: they use a fake SheetClient (and vitest.config.mts
 * swaps google-auth-library for a stub that throws, in case one ever does).
 */

import "server-only";
import { existsSync } from "node:fs";
import { GoogleAuth } from "google-auth-library";
import { sheetSettings, type SheetSettings } from "./config";
import { SheetKeyError } from "./errors";
import { columnLetter, SHEET_COLUMNS, toSheetValues } from "./columns";
import type { SheetClient } from "./write";

const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const API = "https://sheets.googleapis.com/v4/spreadsheets";

/** The settings from .env.local, checked (the key file must exist, but isn't opened). */
export function currentSheetSettings(): SheetSettings {
  return sheetSettings(process.env, existsSync, process.cwd());
}

/** 'Orders'!A:T, with any ' in the tab name doubled, as Google expects. */
function range(tab: string): string {
  return `'${tab.replace(/'/g, "''")}'!A:${columnLetter(SHEET_COLUMNS.length - 1)}`;
}

export function googleSheetClient(settings: Extract<SheetSettings, { configured: true }>): SheetClient {
  // No keyFile option (deprecated): the library finds the key through GOOGLE_APPLICATION_CREDENTIALS
  // itself (Application Default Credentials). Only built after sheetSettings has checked that
  // setting is set and the file exists, so it never falls back to other credentials on this machine.
  const auth = new GoogleAuth({ scopes: [SCOPE] });
  const base = `${API}/${encodeURIComponent(settings.sheetId)}/values/${encodeURIComponent(range(settings.tab))}`;

  const authorised = async () => {
    try {
      return await auth.getClient();
    } catch {
      throw new SheetKeyError();
    }
  };

  return {
    async readRows() {
      const client = await authorised();
      const res = await client.request<{ values?: unknown[][] }>({ url: base, method: "GET", retry: false });
      return (res.data.values ?? []).map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))));
    },
    async appendRow(cells) {
      const client = await authorised();
      await client.request({
        url: `${base}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        method: "POST",
        data: { values: [toSheetValues(cells)] },
        // Never retried automatically: a retry after a lost reply could add the row twice.
        retry: false,
      });
    },
  };
}
