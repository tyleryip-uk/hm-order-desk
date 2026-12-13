"use client";

/**
 * Approvals saved in this browser (prototype only), for the board and the order page.
 * The rules live in src/lib/approvals; this file only connects them to localStorage and
 * keeps every open page (and other tabs) up to date when something changes.
 */

import { useMemo, useSyncExternalStore } from "react";
import { appendEntry, APPROVALS_KEY, loadLogs, parseLogs, readRaw, resetDemo, saveStaffName, STAFF_NAME_KEY, STORE_PROBLEMS, type LoadResult, type StorageLike } from "@/lib/approvals/store";
import type { LogEntry, Stamp } from "@/lib/approvals/log";
import { parseSheetWrites, saveSheetWrite, SHEET_WRITES_KEY, type SheetWrite, type SheetWrites } from "@/lib/sheet/written";

/** Before the page has read the browser's storage (server render and first paint). */
const NOT_READ = "\u0000not-read";

const listeners = new Set<() => void>();

function storage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The saved text itself: a string, so React can tell cheaply whether anything changed. */
function useRaw(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => {
      const { raw, ok } = readRaw(storage(), key);
      return ok ? raw : NOT_READ + "unavailable";
    },
    () => NOT_READ,
  );
}

export interface SavedApprovals extends LoadResult {
  /** False until the browser's storage has been read (no approvals are shown before that). */
  ready: boolean;
}

export function useSavedApprovals(): SavedApprovals {
  const raw = useRaw(APPROVALS_KEY);
  return useMemo(() => {
    if (raw === NOT_READ) return { ready: false, logs: {}, problem: null };
    if (raw?.startsWith(NOT_READ)) return { ready: true, logs: {}, problem: STORE_PROBLEMS.cantRead };
    return { ready: true, ...parseLogs(raw) };
  }, [raw]);
}

export function useStaffName(): [string, (name: string) => void] {
  const raw = useRaw(STAFF_NAME_KEY);
  const name = raw === null || raw.startsWith(NOT_READ) ? "" : raw;
  const setName = (next: string) => {
    saveStaffName(storage(), next);
    notify();
  };
  return [name, setName];
}

/** Adds an entry to an order's saved log. Returns a problem to show, or null. */
export function saveEntry(orderId: string, entry: LogEntry): string | null {
  const problem = appendEntry(storage(), orderId, entry);
  notify();
  return problem;
}

/** The latest saved log for one order (read fresh, in case another tab added to it). */
export function currentLog(orderId: string): LogEntry[] {
  return loadLogs(storage()).logs[orderId] ?? [];
}

/** Orders this browser has added to the sheet. */
export function useSheetWrites(): SheetWrites {
  const raw = useRaw(SHEET_WRITES_KEY);
  return useMemo(() => (raw === null || raw.startsWith(NOT_READ) ? {} : parseSheetWrites(raw)), [raw]);
}

/** Records that an order was added to the sheet. False if the browser wouldn't save it. */
export function recordSheetWrite(orderId: string, record: SheetWrite): boolean {
  const saved = saveSheetWrite(storage(), orderId, record);
  notify();
  return saved;
}

export function resetSavedApprovals(): string | null {
  const problem = resetDemo(storage());
  notify();
  return problem;
}

/** Who, when and a new id for an approval or withdrawal. */
export function newStamp(by: string): Stamp {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return { by, at: new Date().toISOString(), id };
}
