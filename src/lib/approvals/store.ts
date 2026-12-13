/**
 * Saving approvals in the browser (prototype only). A real version would store them on
 * the server, with staff signing in, so everyone sees the same approvals.
 *
 * What comes back from the browser is treated as untrusted: it's checked against a schema,
 * and anything that doesn't fit is ignored (and kept aside, not thrown away). Every read
 * and write is wrapped in try/catch, because storage can be turned off or full.
 */

import { z } from "zod";
import { SHEET_WRITES_KEY } from "@/lib/sheet/written";
import type { LogEntry } from "./log";

export const APPROVALS_KEY = "hm-order-desk:approvals:v1";
/** Saved text that couldn't be read is copied here, so nothing is silently lost. */
export const UNREADABLE_KEY = "hm-order-desk:approvals:v1:unreadable";
export const STAFF_NAME_KEY = "hm-order-desk:staff-name";

/** The parts of localStorage we use, so tests can pass in a fake. */
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Approval logs by order id. */
export type ApprovalLogs = Record<string, LogEntry[]>;

export const STORE_PROBLEMS = {
  unreadable: "Some approvals saved in this browser couldn't be read, so they're not used.",
  cantRead: "This browser won't let the Order Desk read saved approvals (storage may be turned off).",
  cantSave: "This browser won't let the Order Desk save approvals (storage may be turned off or full). The approval wasn't saved.",
} as const;

const text = z.string().trim().min(1);
const value = z.union([text, z.number().finite()]);

const approvalSchema = z.object({
  type: z.literal("approval"),
  id: text,
  field: z.enum(["widthMm", "heightMm", "depthMm", "paintColour", "stoneTop", "basin", "taps", "waste", "partner", "deliveryTown", "deliveryWeek", "note"]),
  value,
  quantity: z.number().int().min(1).optional(),
  choseFrom: z.array(value).optional(),
  reviewed: z.array(z.string()),
  approvedBy: text,
  approvedAt: z.iso.datetime(),
});

const withdrawalSchema = z.object({
  type: z.literal("withdrawal"),
  id: text,
  approvalId: text,
  withdrawnBy: text,
  withdrawnAt: z.iso.datetime(),
});

/** One saved log entry (also used to check approval logs sent to the server). */
export const entrySchema = z.discriminatedUnion("type", [approvalSchema, withdrawalSchema]);

export interface LoadResult {
  logs: ApprovalLogs;
  problem: string | null;
}

/** Reads the saved text (null if nothing is saved). Never throws. */
export function parseLogs(raw: string | null): LoadResult {
  if (raw === null) return { logs: {}, problem: null };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { logs: {}, problem: STORE_PROBLEMS.unreadable };
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) return { logs: {}, problem: STORE_PROBLEMS.unreadable };

  const logs: ApprovalLogs = {};
  let dropped = false;
  for (const [orderId, entries] of Object.entries(data)) {
    if (!Array.isArray(entries)) {
      dropped = true;
      continue;
    }
    const kept: LogEntry[] = [];
    for (const entry of entries) {
      const parsed = entrySchema.safeParse(entry);
      if (parsed.success) kept.push(parsed.data as LogEntry);
      else dropped = true;
    }
    logs[orderId] = kept;
  }
  return { logs, problem: dropped ? STORE_PROBLEMS.unreadable : null };
}

export function readRaw(storage: StorageLike | null, key: string): { raw: string | null; ok: boolean } {
  if (!storage) return { raw: null, ok: false };
  try {
    return { raw: storage.getItem(key), ok: true };
  } catch {
    return { raw: null, ok: false };
  }
}

/** Loads every order's approval log. Never throws. */
export function loadLogs(storage: StorageLike | null): LoadResult {
  const { raw, ok } = readRaw(storage, APPROVALS_KEY);
  if (!ok) return { logs: {}, problem: STORE_PROBLEMS.cantRead };
  return parseLogs(raw);
}

/**
 * Adds one entry to an order's saved log. Add-only: it starts from what's saved now (another
 * tab may have added to it) and never changes or removes an entry. If the saved text couldn't
 * all be read, it's copied aside first so nothing is lost. Returns a problem, or null if saved.
 */
export function appendEntry(storage: StorageLike | null, orderId: string, entry: LogEntry): string | null {
  if (!storage) return STORE_PROBLEMS.cantSave;
  try {
    const raw = storage.getItem(APPROVALS_KEY);
    const current = parseLogs(raw);
    if (current.problem && raw !== null && storage.getItem(UNREADABLE_KEY) === null) storage.setItem(UNREADABLE_KEY, raw);
    const log = current.logs[orderId] ?? [];
    if (log.some((e) => e.id === entry.id)) return null;
    storage.setItem(APPROVALS_KEY, JSON.stringify({ ...current.logs, [orderId]: [...log, entry] }));
    return null;
  } catch {
    return STORE_PROBLEMS.cantSave;
  }
}

/** "Reset demo": removes every saved approval (and anything kept aside) and the record of rows added to the sheet (not the rows themselves). Returns a problem or null. */
export function resetDemo(storage: StorageLike | null): string | null {
  if (!storage) return STORE_PROBLEMS.cantSave;
  try {
    storage.removeItem(APPROVALS_KEY);
    storage.removeItem(UNREADABLE_KEY);
    storage.removeItem(SHEET_WRITES_KEY);
    return null;
  } catch {
    return STORE_PROBLEMS.cantSave;
  }
}

export function saveStaffName(storage: StorageLike | null, name: string): void {
  try {
    storage?.setItem(STAFF_NAME_KEY, name);
  } catch {
    // Not saving the name is fine: staff just type it again.
  }
}
