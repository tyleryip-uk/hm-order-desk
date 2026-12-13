import { describe, expect, it } from "vitest";
import { activeApprovals, type ApprovalEntry, type LogEntry } from "@/lib/approvals/log";
import { buildOrderFromFiles, type OrderFiles } from "@/lib/orders/order";
import { SAMPLE_ORDERS } from "@/lib/orders/samples";
import { EMMA_ROW, fakeSheet, sheetLine } from "@/test/sheet";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SHEET_COLUMNS } from "./columns";
import { SHEET_ERRORS } from "./errors";
import { lastUpdatedTime, ROW_PROBLEMS, sheetRow } from "./row";
import { findSameOrder, handleSheetRequest, replyStatus, headerProblem, sheetRequestSchema, WRITE_PROBLEMS, type SheetRequest } from "./write";

const NOW = new Date("2026-12-13T10:05:00Z");

function filesFor(short: string): OrderFiles {
  const sample = SAMPLE_ORDERS.find((o) => o.short === short)!;
  const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  return {
    id: sample.id,
    conversationText: read(join("data", "conversations", sample.conversationFile)),
    replyText: read(join("data", "recorded-replies", `${short}.json`)),
  };
}

const emma = (change: Partial<SheetRequest> = {}): SheetRequest => ({
  mode: "write",
  orderId: "emma-clarke",
  log: [],
  preview: EMMA_ROW,
  yearConfirmed: false,
  ...change,
});

describe("handleSheetRequest", () => {
  it("adds Emma's row with the next Order ID, exactly as previewed", async () => {
    const sheet = fakeSheet([[...SHEET_COLUMNS], sheetLine("HM-2026-0142", "Someone Else", "01/11/2026 10:00")]);
    const result = await handleSheetRequest(emma(), filesFor("emma"), sheet.client, NOW);
    expect(result).toEqual({ ok: true, mode: "write", sheetOrderId: "HM-2026-0143", sameCustomer: [] });
    expect(sheet.appended).toEqual([["HM-2026-0143", ...EMMA_ROW.slice(1)]]);
  });

  it("check mode says which Order ID it would use, and writes nothing", async () => {
    const sheet = fakeSheet();
    const result = await handleSheetRequest(emma({ mode: "check" }), filesFor("emma"), sheet.client, NOW);
    expect(result).toEqual({ ok: true, mode: "check", sheetOrderId: "HM-2026-0001", sameCustomer: [] });
    expect(sheet.appended).toEqual([]);
  });

  it("refuses if the row isn't exactly the preview the person confirmed", async () => {
    const sheet = fakeSheet();
    const preview = [...EMMA_ROW];
    preview[8] = "Forest Green";
    expect(await handleSheetRequest(emma({ preview }), filesFor("emma"), sheet.client, NOW)).toEqual({ ok: false, problem: WRITE_PROBLEMS.changed });
    expect(sheet.appended).toEqual([]);
  });

  it("refuses an order that isn't Ready to quote", async () => {
    const sheet = fakeSheet();
    const result = await handleSheetRequest(emma({ orderId: "raj-patel" }), filesFor("raj"), sheet.client, NOW);
    expect(result).toEqual({ ok: false, problem: ROW_PROBLEMS.notReady });
    expect(sheet.appended).toEqual([]);
  });

  it("rebuilds the order with the approvals sent: Sophie only goes in once her changes are approved", async () => {
    const approval = (id: string, field: ApprovalEntry["field"], value: string | number): LogEntry => ({
      type: "approval",
      id,
      field,
      value,
      reviewed: [],
      approvedBy: "Priya",
      approvedAt: "2026-12-11T14:05:00.000Z",
    });
    const log = [approval("a1", "widthMm", 1300), approval("a2", "stoneTop", "Arabescato Marble")];
    const files = filesFor("sophie");
    const row = sheetRow(buildOrderFromFiles(files, activeApprovals(log)));
    if (!row.ok) throw new Error("Sophie should be ready once approved");
    const request = emma({ orderId: "sophie-turner", preview: row.cells });

    const sheet = fakeSheet();
    expect(await handleSheetRequest({ ...request, log: [] }, files, sheet.client, NOW)).toEqual({ ok: false, problem: ROW_PROBLEMS.notReady });
    expect(await handleSheetRequest({ ...request, log }, files, sheet.client, NOW)).toMatchObject({ ok: true, sheetOrderId: "HM-2026-0001" });
    expect(sheet.appended[0].slice(5, 8)).toEqual(["1300", "550", "520"]);
  });

  it("refuses when the order isn't found", async () => {
    expect(await handleSheetRequest(emma(), null, fakeSheet().client, NOW)).toEqual({ ok: false, problem: WRITE_PROBLEMS.noOrder });
  });

  it("refuses a second row for the same order (same customer and Last updated)", async () => {
    const sheet = fakeSheet([[...SHEET_COLUMNS], sheetLine("HM-2026-0007", "Emma Clarke", "17/11/2026 20:05")]);
    expect(await handleSheetRequest(emma(), filesFor("emma"), sheet.client, NOW)).toEqual({
      ok: false,
      problem: "This order is already in the sheet as HM-2026-0007. Nothing was added.",
      alreadyInSheet: { sheetOrderId: "HM-2026-0007" },
    });
    expect(sheet.appended).toEqual([]);
  });

  it("after adding once, a second attempt is refused", async () => {
    const sheet = fakeSheet();
    expect((await handleSheetRequest(emma(), filesFor("emma"), sheet.client, NOW)).ok).toBe(true);
    expect(await handleSheetRequest(emma(), filesFor("emma"), sheet.client, NOW)).toEqual({
      ok: false,
      problem: "This order is already in the sheet as HM-2026-0001. Nothing was added.",
      alreadyInSheet: { sheetOrderId: "HM-2026-0001" },
    });
    expect(sheet.appended).toHaveLength(1);
  });

  it("check mode reports an order already in the sheet the same way, and writes nothing", async () => {
    const sheet = fakeSheet([[...SHEET_COLUMNS], sheetLine("HM-2026-0001", "Emma Clarke", "17/11/2026 20:05")]);
    expect(await handleSheetRequest(emma({ mode: "check" }), filesFor("emma"), sheet.client, NOW)).toEqual({
      ok: false,
      problem: "This order is already in the sheet as HM-2026-0001. Nothing was added.",
      alreadyInSheet: { sheetOrderId: "HM-2026-0001" },
    });
    expect(sheet.appended).toEqual([]);
  });

  it("an existing row without an Order ID still counts as already in the sheet", async () => {
    const sheet = fakeSheet([[...SHEET_COLUMNS], sheetLine("", "Emma Clarke", "17/11/2026 20:05")]);
    expect(await handleSheetRequest(emma(), filesFor("emma"), sheet.client, NOW)).toEqual({
      ok: false,
      problem: "This order is already in the sheet. Nothing was added.",
      alreadyInSheet: { sheetOrderId: null },
    });
  });

  it("lists older rows for the same customer, and still allows adding", async () => {
    const sheet = fakeSheet([[...SHEET_COLUMNS], sheetLine("HM-2026-0003", "Emma Clarke", "01/10/2026 09:00")]);
    const result = await handleSheetRequest(emma({ mode: "check" }), filesFor("emma"), sheet.client, NOW);
    expect(result).toEqual({ ok: true, mode: "check", sheetOrderId: "HM-2026-0004", sameCustomer: ["HM-2026-0003"] });
  });

  it("refuses if the sheet's columns aren't the team's", async () => {
    const header: string[] = [...SHEET_COLUMNS];
    header[13] = "Quote";
    const sheet = fakeSheet([header]);
    expect(await handleSheetRequest(emma(), filesFor("emma"), sheet.client, NOW)).toEqual({
      ok: false,
      problem: "The sheet's columns don't match. Column N is “Quote” but should be “Quote (£)”. Nothing was added to the sheet.",
    });
    expect(sheet.appended).toEqual([]);
  });

  it("turns Google errors into plain English", async () => {
    const reading = fakeSheet(undefined, { read: { response: { status: 403 } } });
    expect(await handleSheetRequest(emma(), filesFor("emma"), reading.client, NOW)).toEqual({
      ok: false,
      problem: `${SHEET_ERRORS.notShared} ${SHEET_ERRORS.nothingWritten}`,
      sheetFailed: true,
    });
    const adding = fakeSheet(undefined, { append: new Error("socket hang up") });
    expect(await handleSheetRequest(emma(), filesFor("emma"), adding.client, NOW)).toEqual({
      ok: false,
      problem: `${SHEET_ERRORS.unreachable} ${SHEET_ERRORS.maybeWritten}`,
      sheetFailed: true,
    });
  });
});

describe("replyStatus", () => {
  it("tells apart an unknown order, a Google failure and the Order Desk's own refusals", () => {
    expect(replyStatus({ ok: true, mode: "check", sheetOrderId: "HM-2026-0001", sameCustomer: [] })).toBe(200);
    expect(replyStatus({ ok: false, problem: WRITE_PROBLEMS.noOrder })).toBe(404);
    expect(replyStatus({ ok: false, problem: SHEET_ERRORS.unreachable, sheetFailed: true })).toBe(502);
    expect(replyStatus({ ok: false, problem: WRITE_PROBLEMS.changed })).toBe(409);
    expect(replyStatus({ ok: false, problem: "already", alreadyInSheet: { sheetOrderId: null } })).toBe(409);
  });
});

describe("handleSheetRequest: assumed delivery year", () => {
  // No sample is Ready to quote with a delivery week, so this adds one to Emma's order: a line
  // in her last email, and the matching quote in her recorded reply.
  const WEEK = "Delivery in the week of 18 January would be ideal.";
  function emmaWithWeek(): OrderFiles {
    const files = filesFor("emma");
    const conversationText = files.conversationText!.replace("Can you send us a quote?", `${WEEK}\n\nCan you send us a quote?`);
    const reply = JSON.parse(files.replyText!);
    const tool = reply.content.find((c: { type: string }) => c.type === "tool_use");
    tool.input.deliveryWeek = { value: "the week of 18 January", evidence: [{ quote: WEEK, messageId: "m3" }], candidates: [], history: [] };
    return { ...files, conversationText, replyText: JSON.stringify(reply) };
  }
  const preview = [...EMMA_ROW];
  preview[16] = "w/c 18 Jan 2027";

  it("the year must be confirmed before writing", async () => {
    const sheet = fakeSheet();
    expect(await handleSheetRequest(emma({ preview }), emmaWithWeek(), sheet.client, NOW)).toEqual({
      ok: false,
      problem: WRITE_PROBLEMS.confirmYear,
    });
    expect(sheet.appended).toEqual([]);
  });

  it("once confirmed, the row goes in with w/c 18 Jan 2027", async () => {
    const sheet = fakeSheet();
    const result = await handleSheetRequest(emma({ preview, yearConfirmed: true }), emmaWithWeek(), sheet.client, NOW);
    expect(result.ok).toBe(true);
    expect(sheet.appended[0][16]).toBe("w/c 18 Jan 2027");
  });
});

describe("findSameOrder", () => {
  const body = [sheetLine("HM-2026-0007", "Emma Clarke", "17/11/2026 20:05")];

  it("matches the same customer and Last updated, compared as times", () => {
    expect(findSameOrder(body, "Emma Clarke", "17/11/2026 20:05").kind).toBe("found");
    // Reformatted in the sheet: still the same time.
    for (const cell of ["2026-11-17 20:05:00", "17/11/2026 20:05:00", " 17/11/2026 20:05 "]) {
      expect(findSameOrder([sheetLine("", "Emma Clarke", cell)], "Emma Clarke", "17/11/2026 20:05").kind, cell).toBe("found");
    }
  });

  it("a different time or customer isn't the same order", () => {
    expect(findSameOrder(body, "Emma Clarke", "17/11/2026 20:06").kind).toBe("none");
    expect(findSameOrder(body, "Raj Patel", "17/11/2026 20:05").kind).toBe("none");
    // A sheet row with a blank or unreadable Last updated never matches.
    expect(findSameOrder([sheetLine("", "Emma Clarke", "")], "Emma Clarke", "17/11/2026 20:05").kind).toBe("none");
    expect(findSameOrder([sheetLine("", "Emma Clarke", "last Tuesday")], "Emma Clarke", "17/11/2026 20:05").kind).toBe("none");
  });

  it("refuses to guess when this order has no Last updated", () => {
    expect(findSameOrder([sheetLine("", "Emma Clarke", "")], "Emma Clarke", "")).toEqual({ kind: "no-date" });
  });
});

describe("lastUpdatedTime", () => {
  it.each([
    ["17/11/2026 20:05", "2026-11-17 20:05"],
    ["7/1/2027 9:05", "2027-01-07 09:05"],
    ["2026-11-17 20:05:59", "2026-11-17 20:05"],
    ["2026-11-17T20:05", "2026-11-17 20:05"],
    ["", null],
    ["17 Nov 2026", null],
  ])("%j → %j", (cell, time) => {
    expect(lastUpdatedTime(cell)).toBe(time);
  });
});

describe("headerProblem", () => {
  it("accepts the exact columns, ignoring spaces around them", () => {
    expect(headerProblem(SHEET_COLUMNS.map((c) => ` ${c} `))).toBeNull();
  });
  it("an empty tab", () => {
    expect(headerProblem(undefined)).toBe(WRITE_PROBLEMS.emptySheet);
    expect(headerProblem(["", ""])).toBe(WRITE_PROBLEMS.emptySheet);
  });
  it("a missing or extra column", () => {
    expect(headerProblem(SHEET_COLUMNS.slice(0, -1))).toMatch(/Column T is empty but should be “Last updated”/);
    expect(headerProblem([...SHEET_COLUMNS, "Extra"])).toMatch(/Column U is “Extra” but should be empty/);
  });
});

describe("sheetRequestSchema", () => {
  it("accepts a proper request and rejects a short preview or a bad log entry", () => {
    const ok = { mode: "write", orderId: "emma-clarke", log: [], preview: EMMA_ROW, yearConfirmed: true };
    expect(sheetRequestSchema.safeParse(ok).success).toBe(true);
    expect(sheetRequestSchema.safeParse({ ...ok, preview: EMMA_ROW.slice(1) }).success).toBe(false);
    expect(sheetRequestSchema.safeParse({ ...ok, log: [{ type: "approval" }] }).success).toBe(false);
    expect(sheetRequestSchema.safeParse({ ...ok, mode: "delete" }).success).toBe(false);
  });
});
