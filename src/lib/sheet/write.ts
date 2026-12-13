/**
 * Checking and writing an order's row to the Google Sheet. Pure apart from the SheetClient
 * it's given: the server passes the real Google client, tests pass a fake.
 *
 * Nothing is trusted from the browser except which order, its approval log and what the
 * person saw. The order is rebuilt here with the same checks, and the row is written only if:
 *   1. the order is Ready to quote;
 *   2. the rebuilt row is exactly the preview the person confirmed;
 *   3. a delivery year to confirm (not given, or looks wrong) was confirmed;
 *   4. the sheet's header row is exactly the team's columns;
 *   5. the sheet has no row for this customer with the same Last updated, compared as times
 *      (already written). An order with no Last updated is refused rather than guessed.
 * The Order ID is the next number after the highest in the sheet.
 *
 * mode "check" does steps 1 to 5 and says which Order ID it would use, without writing.
 */

import { z } from "zod";
import { activeApprovals, type LogEntry } from "@/lib/approvals/log";
import { entrySchema } from "@/lib/approvals/store";
import { buildOrderFromFiles, type OrderFiles } from "@/lib/orders/order";
import { columnIndex, columnLetter, SHEET_COLUMNS } from "./columns";
import { CONFIRM_YEAR_FIRST } from "./delivery-week";
import { describeSheetError } from "./errors";
import { nextOrderId, ukYear } from "./order-id";
import { lastUpdatedTime, sheetRow } from "./row";

/** What the server needs from Google. Rows are the tab's cells as text, header row first. */
export interface SheetClient {
  readRows(): Promise<string[][]>;
  appendRow(cells: string[]): Promise<void>;
}

export const sheetRequestSchema = z.object({
  mode: z.enum(["check", "write"]),
  orderId: z.string().min(1),
  log: z.array(entrySchema),
  preview: z.array(z.string()).length(SHEET_COLUMNS.length),
  yearConfirmed: z.boolean(),
});

export type SheetRequest = Omit<z.infer<typeof sheetRequestSchema>, "log"> & { log: LogEntry[] };

export type SheetResponse =
  | {
      ok: true;
      mode: "check" | "write";
      /** The Order ID the row would get (check) or got (write). */
      sheetOrderId: string;
      /** Order IDs of other rows for the same customer already in the sheet. */
      sameCustomer: string[];
    }
  | {
      ok: false;
      problem: string;
      /** Set when the refusal is because this order is already in the sheet (Order ID null if that row has none). */
      alreadyInSheet?: { sheetOrderId: string | null };
      /** Set when Google Sheets itself failed (not a refusal by the Order Desk). */
      sheetFailed?: true;
    };

/** The HTTP status for a reply: 404 unknown order, 502 Google failed, 409 any other refusal. */
export function replyStatus(response: SheetResponse): number {
  if (response.ok) return 200;
  if (response.problem === WRITE_PROBLEMS.noOrder) return 404;
  if (response.sheetFailed) return 502;
  return 409;
}

export const WRITE_PROBLEMS = {
  badRequest: "The request couldn't be read. Reload the page and try again.",
  noOrder: "That order wasn't found.",
  changed: "The order has changed since you checked the preview. Please check the new preview before adding it.",
  confirmYear: CONFIRM_YEAR_FIRST,
  noLastUpdated:
    "This order has no Last updated date, so the Order Desk can't check whether it's already in the sheet. Nothing was added: download the CSV and check the sheet by hand.",
  emptySheet: "The sheet's tab is empty. It needs the team's header row first (see data/google-sheet-columns.md).",
} as const;

/** Why the header row isn't the team's columns, or null if it is. */
export function headerProblem(header: string[] | undefined): string | null {
  if (!header || header.every((h) => h.trim() === "")) return WRITE_PROBLEMS.emptySheet;
  for (let i = 0; i < Math.max(header.length, SHEET_COLUMNS.length); i++) {
    const got = (header[i] ?? "").trim();
    const want = SHEET_COLUMNS[i] ?? "";
    if (got !== want) {
      const describe = (v: string) => (v === "" ? "empty" : `“${v}”`);
      return `The sheet's columns don't match. Column ${columnLetter(i)} is ${describe(got)} but should be ${describe(want)}. Nothing was added to the sheet.`;
    }
  }
  return null;
}

const at = (r: string[], column: (typeof SHEET_COLUMNS)[number]) => (r[columnIndex(column)] ?? "").trim();

/**
 * Finds a sheet row for the same order: the same customer and the same Last updated, compared as
 * times (so a reformatted date still matches). Refuses to guess when this order has no date.
 */
export function findSameOrder(
  body: string[][],
  customer: string,
  lastUpdated: string,
): { kind: "found"; row: string[] } | { kind: "none" } | { kind: "no-date" } {
  const time = lastUpdatedTime(lastUpdated);
  if (time === null) return { kind: "no-date" };
  const row = body.find((r) => at(r, "Customer") === customer.trim() && lastUpdatedTime(at(r, "Last updated")) === time);
  return row ? { kind: "found", row } : { kind: "none" };
}

export async function handleSheetRequest(
  request: SheetRequest,
  files: OrderFiles | null,
  client: SheetClient,
  now: Date,
): Promise<SheetResponse> {
  if (!files) return { ok: false, problem: WRITE_PROBLEMS.noOrder };

  const row = sheetRow(buildOrderFromFiles(files, activeApprovals(request.log)));
  if (!row.ok) return { ok: false, problem: row.problem };
  if (row.cells.some((cell, i) => cell !== request.preview[i])) return { ok: false, problem: WRITE_PROBLEMS.changed };
  if (row.yearToConfirm !== null && !request.yearConfirmed) return { ok: false, problem: WRITE_PROBLEMS.confirmYear };

  let rows: string[][];
  try {
    rows = await client.readRows();
  } catch (error) {
    return { ok: false, problem: describeSheetError(error, false), sheetFailed: true };
  }
  const problem = headerProblem(rows[0]);
  if (problem) return { ok: false, problem };

  const customer = row.cells[columnIndex("Customer")];
  const body = rows.slice(1);
  const duplicate = findSameOrder(body, customer, row.cells[columnIndex("Last updated")]);
  if (duplicate.kind === "no-date") return { ok: false, problem: WRITE_PROBLEMS.noLastUpdated };
  if (duplicate.kind === "found") {
    const already = duplicate.row;
    const id = at(already, "Order ID");
    return {
      ok: false,
      problem: `This order is already in the sheet${id ? ` as ${id}` : ""}. Nothing was added.`,
      alreadyInSheet: { sheetOrderId: id || null },
    };
  }
  const sameCustomer = body.filter((r) => at(r, "Customer") === customer).map((r) => at(r, "Order ID") || "(no Order ID)");

  const sheetOrderId = nextOrderId(body.map((r) => at(r, "Order ID")), ukYear(now));
  if (request.mode === "check") return { ok: true, mode: "check", sheetOrderId, sameCustomer };

  const cells = [...row.cells];
  cells[columnIndex("Order ID")] = sheetOrderId;
  try {
    await client.appendRow(cells);
  } catch (error) {
    return { ok: false, problem: describeSheetError(error, true), sheetFailed: true };
  }
  return { ok: true, mode: "write", sheetOrderId, sameCustomer };
}
