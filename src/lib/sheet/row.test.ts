import { describe, expect, it } from "vitest";
import type { Order } from "@/lib/orders/order";
import { emptyField, type Evidence, type OrderSpec } from "@/lib/spec/types";
import { sampleOrder } from "@/test/orders";
import { EMMA_ROW } from "@/test/sheet";
import { columnIndex, SHEET_COLUMNS, type SheetColumn } from "./columns";
import { sheetNoteParts } from "./notes";
import { formatLastUpdated, ROW_PROBLEMS, sheetRow } from "./row";

const customerQuote = (timestamp: string, quote = "quote"): Evidence => ({
  quote,
  messageId: "m3",
  verified: true,
  timestamp,
  sender: "customer",
});

/** Emma's order (Ready to quote) with some details changed for a test. */
function emmaWith(change: (spec: OrderSpec) => void): Order {
  const order = structuredClone(sampleOrder("emma"));
  if (!order.result.ok) throw new Error("Emma's sample should load");
  change(order.result.spec);
  return order;
}

const cell = (row: ReturnType<typeof sheetRow>, column: SheetColumn) => (row.ok ? row.cells[columnIndex(column)] : null);

describe("sheetRow", () => {
  it("Emma: every column in the sheet's order, Order ID and staff columns blank", () => {
    expect(sheetRow(sampleOrder("emma"))).toEqual({ ok: true, cells: EMMA_ROW, yearToConfirm: null, warnings: [] });
    expect(EMMA_ROW).toHaveLength(SHEET_COLUMNS.length);
  });

  it("refuses orders that aren't Ready to quote", () => {
    for (const name of ["raj", "daniel", "sophie"] as const) {
      expect(sheetRow(sampleOrder(name))).toEqual({ ok: false, problem: ROW_PROBLEMS.notReady });
    }
  });

  it("refuses an order whose Claude answer couldn't be used", () => {
    const order = sampleOrder("emma");
    expect(sheetRow({ ...order, result: { ok: false, error: "x", model: null } })).toEqual({ ok: false, problem: ROW_PROBLEMS.unreadable });
  });

  it("Sophie, once her changes are approved: Taps x2 in Notes", () => {
    const at = "2026-12-11T14:05:00Z";
    const order = sampleOrder("sophie", [
      { field: "widthMm", value: 1300, approvedBy: "Priya", approvedAt: at },
      { field: "stoneTop", value: "Arabescato Marble", approvedBy: "Priya", approvedAt: at },
    ]);
    const row = sheetRow(order);
    expect(cell(row, "Width (mm)")).toBe("1300");
    expect(cell(row, "Stone top")).toBe("Arabescato Marble");
    expect(cell(row, "Taps")).toBe("Deck Mixer, Brushed Brass");
    expect(cell(row, "Notes")).toMatch(/^Taps x2/);
  });

  it("converts the delivery week, marks an assumed year and fills partner and town", () => {
    const order = emmaWith((spec) => {
      spec.details.deliveryWeek = { ...emptyField(), value: "the week of 18 January", status: "confirmed", evidence: [customerQuote("2026-11-26T19:22")] };
      spec.details.deliveryTown = { ...emptyField(), value: "Leeds", status: "confirmed", evidence: [customerQuote("2026-11-26T19:22")] };
      spec.details.partner = { ...emptyField(), value: "Hart Interiors", status: "confirmed", evidence: [customerQuote("2026-11-25T21:14")] };
    });
    const row = sheetRow(order);
    expect(row).toMatchObject({ ok: true, yearToConfirm: { year: 2027, reason: "the customer didn't say the year" }, warnings: [] });
    expect(cell(row, "Delivery week")).toBe("w/c 18 Jan 2027");
    expect(cell(row, "Delivery address (town)")).toBe("Leeds");
    expect(cell(row, "Partner")).toBe("Hart Interiors");
    expect(cell(row, "Last updated")).toBe("26/11/2026 19:22");
  });

  it("converts from the customer's own quote: their year is used, nothing to confirm", () => {
    const order = emmaWith((spec) => {
      spec.details.deliveryWeek = {
        ...emptyField(),
        value: "w/c 18th Jan",
        status: "confirmed",
        evidence: [customerQuote("2026-11-26T19:22", "the week of 18 January 2027 please")],
      };
    });
    const row = sheetRow(order);
    expect(cell(row, "Delivery week")).toBe("w/c 18 Jan 2027");
    expect(row.ok && row.yearToConfirm).toBeNull();
  });

  it("leaves Delivery week blank, with a warning, when no date can be read", () => {
    const order = emmaWith((spec) => {
      spec.details.deliveryWeek = { ...emptyField(), value: "early spring", status: "confirmed", evidence: [customerQuote("2026-11-17T20:05")] };
    });
    const row = sheetRow(order);
    expect(cell(row, "Delivery week")).toBe("");
    expect(row.ok && row.yearToConfirm).toBeNull();
    expect(row.ok && row.warnings[0]).toMatch(/^Delivery week: “early spring”\. No date could be read/);
  });

  it("Last updated ignores staff messages and quotes that weren't found", () => {
    const order = emmaWith((spec) => {
      spec.product.waste.evidence.push({ ...customerQuote("2026-12-01T10:00"), sender: "staff" });
      spec.product.waste.evidence.push({ ...customerQuote("2026-12-02T10:00"), verified: false });
    });
    expect(cell(sheetRow(order), "Last updated")).toBe("17/11/2026 20:05");
  });
});

describe("formatLastUpdated", () => {
  it("writes UK date and time as the sheet does", () => {
    expect(formatLastUpdated("2026-11-17T20:05")).toBe("17/11/2026 20:05");
    expect(formatLastUpdated("2026-11-17T20:05:31")).toBe("17/11/2026 20:05");
    expect(formatLastUpdated(null)).toBe("");
  });
});

describe("sheetRow: a delivery year that looks wrong", () => {
  it("the customer wrote a year before their message: staff must confirm it, and see why", () => {
    const order = emmaWith((spec) => {
      spec.details.deliveryWeek = {
        ...emptyField(),
        value: "the week of 18 January 2026",
        status: "confirmed",
        evidence: [customerQuote("2026-11-26T19:22", "the week of 18 January 2026 please")],
      };
    });
    const row = sheetRow(order);
    expect(cell(row, "Delivery week")).toBe("w/c 18 Jan 2026");
    expect(row.ok && row.yearToConfirm).toEqual({ year: 2026, reason: "this date is before the customer's message" });
  });
});

describe("sheetNoteParts", () => {
  it("an approved unverified note says who approved it and has no customer quote", () => {
    const order = emmaWith((spec) => {
      spec.details.notes.push({
        text: "Leave with neighbour",
        status: "unverified",
        evidence: [{ quote: "leave it next door", messageId: "m3", verified: false, timestamp: null, sender: null }],
        problems: [],
        approval: { field: "note", value: "Leave with neighbour", approvedBy: "Priya", approvedAt: "2026-12-11T14:05:00Z" },
      });
    });
    if (!order.result.ok) throw new Error("expected a spec");
    expect(sheetNoteParts(order.result.spec).map((p) => [p.text, p.customerQuotes.length, p.approvedBy])).toEqual([
      ["Tap pipework already in wall", 1, null],
      ["Leave with neighbour", 0, "Priya"],
    ]);
    expect(cell(sheetRow(order), "Notes")).toBe("Tap pipework already in wall; Leave with neighbour");
  });
});
