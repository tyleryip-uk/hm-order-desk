/**
 * Which orders this browser has added to the sheet (prototype only), so the order page can
 * say "Added to the sheet as HM-2026-0143 by Priya". The server's duplicate check is what
 * actually stops a second row; this is only for showing it.
 */

import { z } from "zod";
import type { StorageLike } from "@/lib/approvals/store";

export const SHEET_WRITES_KEY = "hm-order-desk:sheet-writes:v1";

const recordSchema = z.object({
  sheetOrderId: z.string().min(1),
  writtenBy: z.string().min(1),
  /** ISO date-time. */
  writtenAt: z.iso.datetime(),
});

export type SheetWrite = z.infer<typeof recordSchema>;
export type SheetWrites = Record<string, SheetWrite>;

/** Reads the saved records; anything unreadable is left out. Never throws. */
export function parseSheetWrites(raw: string | null): SheetWrites {
  if (raw === null) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (data === null || typeof data !== "object" || Array.isArray(data)) return {};
    const out: SheetWrites = {};
    for (const [orderId, record] of Object.entries(data)) {
      const parsed = recordSchema.safeParse(record);
      if (parsed.success) out[orderId] = parsed.data;
    }
    return out;
  } catch {
    return {};
  }
}

/** Saves that an order was added. Returns false if the browser wouldn't save it. */
export function saveSheetWrite(storage: StorageLike | null, orderId: string, record: SheetWrite): boolean {
  if (!storage) return false;
  try {
    const current = parseSheetWrites(storage.getItem(SHEET_WRITES_KEY));
    storage.setItem(SHEET_WRITES_KEY, JSON.stringify({ ...current, [orderId]: record }));
    return true;
  } catch {
    return false;
  }
}
