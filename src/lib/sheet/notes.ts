/**
 * The text for the sheet's Notes column.
 *
 * The sheet has no quantity column, so a taps quantity above 1 goes here as "Taps x2".
 * A quantity of 1 is the normal case and isn't written. Other notes follow, in order, but
 * only verified notes and unverified notes a person approved (see spec/notes.ts).
 */

import { noteGoesToSheet } from "@/lib/spec/notes";
import type { OrderSpec } from "@/lib/spec/types";

/** Notes that only repeat a taps quantity ("Taps x2"): dropped, because the taps field is the source. */
const TAPS_QUANTITY_NOTE = /^\s*taps?\s*x\s*\d+\s*\.?\s*$/i;

export function sheetNotes(spec: OrderSpec): string {
  const { taps } = spec.product;
  const parts: string[] = [];
  if (taps.value !== null && taps.quantity > 1) parts.push(`Taps x${taps.quantity}`);
  parts.push(
    ...spec.details.notes
      .filter(noteGoesToSheet)
      .map((n) => n.text)
      .filter((text) => text !== "" && !TAPS_QUANTITY_NOTE.test(text)),
  );
  return parts.join("; ");
}
