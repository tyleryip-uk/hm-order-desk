/**
 * The team's Google Sheet columns, in order (data/google-sheet-columns.md). The Order Desk
 * writes into exactly these columns and refuses to write if the sheet's header row differs.
 */

export const SHEET_COLUMNS = [
  "Order ID",
  "Customer",
  "Channel",
  "Partner",
  "Status",
  "Width (mm)",
  "Height (mm)",
  "Depth (mm)",
  "Paint colour",
  "Stone top",
  "Basin",
  "Taps",
  "Waste",
  "Quote (£)",
  "Deposit paid",
  "Make start",
  "Delivery week",
  "Delivery address (town)",
  "Notes",
  "Last updated",
] as const;

export type SheetColumn = (typeof SHEET_COLUMNS)[number];

/** Where a column sits in the row (0-based). */
export function columnIndex(column: SheetColumn): number {
  return SHEET_COLUMNS.indexOf(column);
}

/** 0 → "A", 19 → "T". */
export function columnLetter(index: number): string {
  return String.fromCharCode("A".charCodeAt(0) + index);
}

/** Columns sent to Google as numbers (everything else is sent as text). */
const NUMBER_COLUMNS = new Set<number>(["Width (mm)", "Height (mm)", "Depth (mm)"].map((c) => SHEET_COLUMNS.indexOf(c as SheetColumn)));

/** The row as Google values: whole numbers in the size columns, text everywhere else. */
export function toSheetValues(cells: string[]): (string | number)[] {
  return cells.map((cell, i) => (NUMBER_COLUMNS.has(i) && /^\d+$/.test(cell) ? Number(cell) : cell));
}
