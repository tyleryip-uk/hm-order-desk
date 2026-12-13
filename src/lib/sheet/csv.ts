/**
 * The sheet row as a CSV file (header row + the order's row), for when the Google Sheet
 * isn't set up. Staff open it or paste it into the sheet themselves.
 *
 * A cell starting with = + - @ (or a tab or carriage return) gets a leading ' so a
 * spreadsheet shows the text instead of running it as a formula.
 */

import { SHEET_COLUMNS } from "./columns";

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]|^\s|\s$/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function sheetRowCsv(cells: string[]): string {
  const line = (values: readonly string[]) => values.map(csvCell).join(",");
  return `${line(SHEET_COLUMNS)}\r\n${line(cells)}\r\n`;
}

/** "emma-clarke" → "emma-clarke-sheet-row.csv". */
export function csvFileName(orderId: string): string {
  return `${orderId.replace(/[^a-z0-9-]/gi, "-")}-sheet-row.csv`;
}
