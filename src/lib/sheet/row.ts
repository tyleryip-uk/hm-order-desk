/**
 * The row the Order Desk writes to the team's Google Sheet (or offers as a CSV), in the
 * exact column order of the sheet. Pure: the server rebuilds it the same way before writing,
 * and refuses if it differs from the preview the person confirmed.
 *
 *   - Only orders that are "Ready to quote".
 *   - Only confirmed (or approved) values; partner and delivery details left blank if missing.
 *   - Order ID is left blank here: it's assigned from the sheet when the row is written.
 *   - Quote (£), Deposit paid and Make start are left blank for staff.
 *   - Delivery week is converted to "w/c 18 Jan 2027" from the customer's own quote that gives
 *     the date (not from the model's wording); an assumed year must be confirmed.
 *   - Last updated is the latest customer message quoted by any value in the row.
 */

import type { Order } from "@/lib/orders/order";
import { noteGoesToSheet } from "@/lib/spec/notes";
import { summariseOrder } from "@/lib/spec/summary";
import { PRODUCT_FIELDS, type Evidence, type OrderSpec, type SpecField } from "@/lib/spec/types";
import { SHEET_COLUMNS, type SheetColumn } from "./columns";
import { deliveryWeek, readSingleDate } from "./delivery-week";
import { sheetNotes } from "./notes";

export const SHEET_STATUS = "Ready to quote";

export const ROW_PROBLEMS = {
  unreadable: "Claude's answer for this order couldn't be used, so it can't go in the sheet.",
  notReady: "Only orders that are Ready to quote can be added to the sheet.",
} as const;

export interface SheetRow {
  /** One value per column, in SHEET_COLUMNS order. Order ID is "" until the row is written. */
  cells: string[];
  /** Set when the delivery week's year wasn't given by the customer: staff must confirm it. */
  /** The delivery year staff must confirm, and why (e.g. the customer didn't say it). */
  yearToConfirm: { year: number; reason: string } | null;
  /** Things staff should know before writing (e.g. a delivery week left blank). */
  warnings: string[];
}

export type SheetRowResult = ({ ok: true } & SheetRow) | { ok: false; problem: string };

const confirmed = <T>(f: SpecField<T>): T | null => (f.status === "confirmed" ? f.value : null);

/** Latest timestamp of a verified customer quote. */
function latestCustomerTime(evidence: Evidence[]): string | null {
  const times = evidence.filter((e) => e.verified && e.sender === "customer" && e.timestamp).map((e) => e.timestamp!);
  return times.length > 0 ? times.reduce((a, b) => (b > a ? b : a)) : null;
}

/** "2026-11-17T20:05" → "17/11/2026 20:05". */
export function formatLastUpdated(timestamp: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(timestamp ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : "";
}

/**
 * A Last updated cell as a comparable time ("2026-11-17 20:05"), or null if it can't be read.
 * Reads the sheet's own format (17/11/2026 20:05, single digits allowed) and the ISO-style form
 * Google Sheets may show after someone reformats the column (2026-11-17 20:05:00). Seconds are
 * ignored: the Order Desk only writes minutes.
 */
export function lastUpdatedTime(cell: string): string | null {
  const text = cell.trim();
  const two = (n: string) => n.padStart(2, "0");
  const uk = /^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text);
  if (uk) return `${uk[3]}-${two(uk[2])}-${two(uk[1])} ${two(uk[4])}:${uk[5]}`;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text);
  if (iso) return `${iso[1]}-${two(iso[2])}-${two(iso[3])} ${two(iso[4])}:${iso[5]}`;
  return null;
}

function lastUpdated(spec: OrderSpec): string | null {
  const { partner, deliveryTown, deliveryWeek: week, notes } = spec.details;
  const evidence = [
    ...PRODUCT_FIELDS.flatMap((f) => spec.product[f].evidence),
    ...[partner, deliveryTown, week].filter((f) => f.status === "confirmed").flatMap((f) => f.evidence),
    ...notes.filter(noteGoesToSheet).flatMap((n) => n.evidence),
  ];
  return latestCustomerTime(evidence);
}

/**
 * The words to convert: the latest verified customer quote giving the same date as the field
 * (it carries the customer's own year, if they gave one). If the field isn't a date, its own
 * wording (which then can't be converted, so the cell stays blank with a warning).
 */
function weekSource(wording: string, evidence: Evidence[]): { text: string; time: string | null } {
  const date = readSingleDate(wording);
  if (date.ok) {
    const quotes = evidence
      .filter((e) => e.verified && e.sender === "customer")
      .filter((e) => {
        const d = readSingleDate(e.quote);
        return d.ok && d.day === date.day && d.month === date.month;
      })
      .sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""));
    if (quotes[0]) return { text: quotes[0].quote, time: quotes[0].timestamp };
  }
  return { text: wording, time: latestCustomerTime(evidence) };
}

export function sheetRow(order: Order): SheetRowResult {
  if (!order.result.ok) return { ok: false, problem: ROW_PROBLEMS.unreadable };
  const spec = order.result.spec;
  if (!summariseOrder(spec).readyToQuote) return { ok: false, problem: ROW_PROBLEMS.notReady };

  const { product, details } = spec;
  const warnings: string[] = [];

  let week = "";
  let yearToConfirm: { year: number; reason: string } | null = null;
  const weekWording = confirmed(details.deliveryWeek);
  if (weekWording !== null) {
    const source = weekSource(weekWording, details.deliveryWeek.evidence);
    const converted = deliveryWeek(source.text, source.time);
    if (converted.ok) {
      week = converted.text;
      if (converted.yearCheck) yearToConfirm = { year: converted.year, reason: converted.yearCheck };
      warnings.push(...converted.warnings);
    } else {
      warnings.push(`Delivery week: “${weekWording}”. ${converted.problem}`);
    }
  }

  const values: Record<SheetColumn, string> = {
    "Order ID": "",
    Customer: details.customer,
    Channel: details.channel ?? "",
    Partner: confirmed(details.partner) ?? "",
    Status: SHEET_STATUS,
    "Width (mm)": String(product.widthMm.value),
    "Height (mm)": String(product.heightMm.value),
    "Depth (mm)": String(product.depthMm.value),
    "Paint colour": String(product.paintColour.value),
    "Stone top": String(product.stoneTop.value),
    Basin: String(product.basin.value),
    Taps: String(product.taps.value),
    Waste: String(product.waste.value),
    "Quote (£)": "",
    "Deposit paid": "",
    "Make start": "",
    "Delivery week": week,
    "Delivery address (town)": confirmed(details.deliveryTown) ?? "",
    Notes: sheetNotes(spec),
    "Last updated": formatLastUpdated(lastUpdated(spec)),
  };

  return { ok: true, cells: SHEET_COLUMNS.map((c) => values[c]), yearToConfirm, warnings };
}
