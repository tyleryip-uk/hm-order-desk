import { describe, expect, it } from "vitest";
import type { ApprovalEntry, WithdrawalEntry } from "./log";
import {
  appendEntry,
  APPROVALS_KEY,
  loadLogs,
  parseLogs,
  resetDemo,
  saveStaffName,
  STAFF_NAME_KEY,
  STORE_PROBLEMS,
  UNREADABLE_KEY,
  type StorageLike,
} from "./store";

/** An in-memory stand-in for localStorage that can be told to fail. */
function fakeStorage(initial: Record<string, string> = {}, fail: { read?: boolean; write?: boolean } = {}) {
  const data = new Map(Object.entries(initial));
  const storage: StorageLike = {
    getItem: (k) => {
      if (fail.read) throw new Error("SecurityError");
      return data.get(k) ?? null;
    },
    setItem: (k, v) => {
      if (fail.write) throw new Error("QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k) => {
      if (fail.write) throw new Error("SecurityError");
      data.delete(k);
    },
  };
  return { storage, data };
}

const approval: ApprovalEntry = {
  type: "approval",
  id: "a1",
  field: "widthMm",
  value: 1300,
  reviewed: ["Changed: was 1100 mm"],
  approvedBy: "Priya",
  approvedAt: "2026-12-11T14:05:00.000Z",
};
const withdrawal: WithdrawalEntry = { type: "withdrawal", id: "w1", approvalId: "a1", withdrawnBy: "Sam", withdrawnAt: "2026-12-11T15:00:00.000Z" };

describe("parseLogs: saved text is untrusted", () => {
  it("nothing saved means no approvals and no problem", () => {
    expect(parseLogs(null)).toEqual({ logs: {}, problem: null });
  });

  it("reads approvals and withdrawals back", () => {
    expect(parseLogs(JSON.stringify({ "sophie-turner": [approval, withdrawal] }))).toEqual({
      logs: { "sophie-turner": [approval, withdrawal] },
      problem: null,
    });
  });

  it("text that isn't JSON, or the wrong shape, is ignored with a problem", () => {
    for (const raw of ["{not json", "[]", "null", '"text"']) {
      expect(parseLogs(raw), raw).toEqual({ logs: {}, problem: STORE_PROBLEMS.unreadable });
    }
  });

  it("drops only the entries that don't fit, and says so", () => {
    const bad = [
      { ...approval, id: "x1", approvedBy: "  " },
      { ...approval, id: "x2", field: "price" },
      { ...approval, id: "x3", approvedAt: "yesterday" },
      { ...approval, id: "x4", quantity: 0 },
      { ...approval, id: "x5", value: { sneaky: true } },
      { ...withdrawal, id: "x6", approvalId: "" },
      { type: "delete", id: "x7" },
    ];
    const result = parseLogs(JSON.stringify({ "sophie-turner": [approval, ...bad], other: "not a list" }));
    expect(result).toEqual({ logs: { "sophie-turner": [approval] }, problem: STORE_PROBLEMS.unreadable });
  });

  it("drops extra properties it doesn't know", () => {
    const result = parseLogs(JSON.stringify({ o: [{ ...approval, injected: "<script>" }] }));
    expect(result.logs.o[0]).toEqual(approval);
  });
});

describe("loadLogs", () => {
  it("says so if the browser won't let us read", () => {
    expect(loadLogs(fakeStorage({}, { read: true }).storage)).toEqual({ logs: {}, problem: STORE_PROBLEMS.cantRead });
    expect(loadLogs(null)).toEqual({ logs: {}, problem: STORE_PROBLEMS.cantRead });
  });
});

describe("appendEntry: add-only", () => {
  it("adds to what's saved now, keeping other orders and earlier entries", () => {
    const { storage, data } = fakeStorage({ [APPROVALS_KEY]: JSON.stringify({ other: [approval], "sophie-turner": [approval] }) });
    expect(appendEntry(storage, "sophie-turner", withdrawal)).toBeNull();
    expect(JSON.parse(data.get(APPROVALS_KEY)!)).toEqual({ other: [approval], "sophie-turner": [approval, withdrawal] });
  });

  it("saving the same entry twice keeps one copy", () => {
    const { storage } = fakeStorage();
    appendEntry(storage, "o", approval);
    appendEntry(storage, "o", approval);
    expect(loadLogs(storage).logs.o).toEqual([approval]);
  });

  it("keeps unreadable saved text aside before writing, so nothing is lost", () => {
    const broken = JSON.stringify({ o: [approval, { type: "approval", id: "half" }] });
    const { storage, data } = fakeStorage({ [APPROVALS_KEY]: broken });
    expect(appendEntry(storage, "o", withdrawal)).toBeNull();
    expect(data.get(UNREADABLE_KEY)).toBe(broken);
    expect(loadLogs(storage)).toEqual({ logs: { o: [approval, withdrawal] }, problem: null });
  });

  it("says so if the browser won't save", () => {
    expect(appendEntry(fakeStorage({}, { write: true }).storage, "o", approval)).toBe(STORE_PROBLEMS.cantSave);
    expect(appendEntry(fakeStorage({}, { read: true }).storage, "o", approval)).toBe(STORE_PROBLEMS.cantSave);
    expect(appendEntry(null, "o", approval)).toBe(STORE_PROBLEMS.cantSave);
  });
});

describe("resetDemo and the staff name", () => {
  it("Reset demo removes saved approvals (and anything kept aside), but not the name", () => {
    const { storage, data } = fakeStorage({ [APPROVALS_KEY]: "{}", [UNREADABLE_KEY]: "x", [STAFF_NAME_KEY]: "Priya" });
    expect(resetDemo(storage)).toBeNull();
    expect([...data.keys()]).toEqual([STAFF_NAME_KEY]);
  });

  it("Reset demo reports a storage failure instead of throwing", () => {
    expect(resetDemo(fakeStorage({}, { write: true }).storage)).toBe(STORE_PROBLEMS.cantSave);
  });

  it("saving the name never throws", () => {
    expect(() => saveStaffName(fakeStorage({}, { write: true }).storage, "Priya")).not.toThrow();
    expect(() => saveStaffName(null, "Priya")).not.toThrow();
  });
});
