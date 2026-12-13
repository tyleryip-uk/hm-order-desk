/**
 * The text for the sheet's Notes column, and where each part of it comes from.
 *
 * The sheet has no quantity column, so a taps quantity above 1 goes here as "Taps x2".
 * A quantity of 1 is the normal case and isn't written. Other notes follow, in order, but
 * only verified notes and unverified notes a person approved (see spec/notes.ts).
 */

import { noteGoesToSheet } from "@/lib/spec/notes";
import type { Evidence, OrderSpec } from "@/lib/spec/types";

/** Notes that only repeat a taps quantity ("Taps x2"): dropped, because the taps field is the source. */
const TAPS_QUANTITY_NOTE = /^\s*taps?\s*x\s*\d+\s*\.?\s*$/i;

export interface SheetNotePart {
  text: string;
  /** The customer's own words behind it (found word for word in their messages). */
  customerQuotes: Evidence[];
  /** For a note that couldn't be verified: who approved this exact text. */
  approvedBy: string | null;
}

const customerQuotes = (evidence: Evidence[]) => evidence.filter((e) => e.verified && e.sender === "customer");

/** Each part of the Notes column, in order, with its source. */
export function sheetNoteParts(spec: OrderSpec): SheetNotePart[] {
  const { taps } = spec.product;
  const parts: SheetNotePart[] = [];
  if (taps.value !== null && taps.quantity > 1) {
    parts.push({ text: `Taps x${taps.quantity}`, customerQuotes: customerQuotes(taps.evidence), approvedBy: null });
  }
  for (const note of spec.details.notes.filter(noteGoesToSheet)) {
    if (note.text === "" || TAPS_QUANTITY_NOTE.test(note.text)) continue;
    parts.push({
      text: note.text,
      customerQuotes: customerQuotes(note.evidence),
      approvedBy: note.status === "confirmed" ? null : (note.approval?.approvedBy ?? null),
    });
  }
  return parts;
}

export function sheetNotes(spec: OrderSpec): string {
  return sheetNoteParts(spec)
    .map((p) => p.text)
    .join("; ");
}
