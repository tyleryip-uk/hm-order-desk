/** Test helpers for the Google Sheet: Emma's expected row and a fake sheet (never Google). */

import { SHEET_COLUMNS } from "@/lib/sheet/columns";
import type { SheetClient } from "@/lib/sheet/write";

/** Emma's row as previewed (Order ID blank until written). */
export const EMMA_ROW = [
  "",
  "Emma Clarke",
  "Email",
  "",
  "Ready to quote",
  "1000",
  "550",
  "460",
  "Heron Grey",
  "Carrara Marble",
  "Oval Undermount Basin",
  "Wall-mounted Mixer, Chrome",
  "Click-clack Waste, Chrome",
  "",
  "",
  "",
  "",
  "",
  "Tap pipework already in wall",
  "17/11/2026 20:05",
];

/** A row for the fake sheet: Order ID, Customer and Last updated, the rest blank. */
export function sheetLine(orderId: string, customer: string, lastUpdated: string): string[] {
  const row: string[] = SHEET_COLUMNS.map(() => "");
  row[0] = orderId;
  row[1] = customer;
  row[SHEET_COLUMNS.length - 1] = lastUpdated;
  return row;
}

/** An in-memory sheet. `fail` makes reading or adding throw the given error. */
export function fakeSheet(rows: string[][] = [[...SHEET_COLUMNS]], fail: { read?: unknown; append?: unknown } = {}) {
  const appended: string[][] = [];
  const client: SheetClient = {
    async readRows() {
      if (fail.read) throw fail.read;
      return rows.map((r) => [...r]);
    },
    async appendRow(cells) {
      if (fail.append) throw fail.append;
      appended.push(cells);
      rows.push(cells);
    },
  };
  return { client, appended, rows };
}
