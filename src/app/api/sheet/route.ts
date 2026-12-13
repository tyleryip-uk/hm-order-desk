/**
 * The Google Sheet, from the order page.
 *
 *   GET  → { configured, problem? }: whether "Add to the sheet" can be offered (otherwise CSV).
 *   POST → checks (mode "check") or adds (mode "write") one order's row. See handleSheetRequest:
 *          the order is rebuilt here and must match the preview the person confirmed.
 *
 * Never says more about the settings than which one is missing.
 */

import { connection, NextResponse } from "next/server";
import { loadSampleOrderFilesById } from "@/lib/orders/load";
import type { SheetStatus } from "@/lib/sheet/config";
import { currentSheetSettings, googleSheetClient } from "@/lib/sheet/google.server";
import { handleSheetRequest, sheetRequestSchema, WRITE_PROBLEMS, type SheetResponse } from "@/lib/sheet/write";
import type { LogEntry } from "@/lib/approvals/log";

export async function GET() {
  await connection();
  const settings = currentSheetSettings();
  const status: SheetStatus = settings.configured ? { configured: true, problem: null } : { configured: false, problem: settings.problem };
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  await connection();
  const reply = (body: SheetResponse, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

  const settings = currentSheetSettings();
  if (!settings.configured) return reply({ ok: false, problem: `The Google Sheet isn't set up: ${settings.problem}` }, 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ ok: false, problem: WRITE_PROBLEMS.badRequest }, 400);
  }
  const parsed = sheetRequestSchema.safeParse(body);
  if (!parsed.success) return reply({ ok: false, problem: WRITE_PROBLEMS.badRequest }, 400);

  const req = { ...parsed.data, log: parsed.data.log as LogEntry[] };
  const result = await handleSheetRequest(req, loadSampleOrderFilesById(req.orderId), googleSheetClient(settings), new Date());
  return reply(result, result.ok ? 200 : 409);
}
