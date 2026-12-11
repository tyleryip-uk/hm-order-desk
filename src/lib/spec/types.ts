/**
 * The order spec: what the customer has chosen, with the evidence behind each choice.
 *
 * The model proposes values; our own code (catalogue check, evidence check and
 * status logic) decides each field's final status.
 */

export const FIELD_STATUSES = ["confirmed", "missing", "conflict", "unverified"] as const;
export type FieldStatus = (typeof FIELD_STATUSES)[number];

export type Sender = "customer" | "staff";

export const CHANNELS = ["Email", "WhatsApp", "Instagram", "Phone"] as const;
export type Channel = (typeof CHANNELS)[number];

/** One quote from the conversation that supports a value, after the evidence check. */
export interface Evidence {
  /** Exact words from the message (see normaliseText for what may differ). */
  quote: string;
  /** Id of the message the quote comes from, e.g. "m3". */
  messageId: string;
  /** True if the quote was found word for word in that message. */
  verified: boolean;
  /** When that message was sent, as "YYYY-MM-DDTHH:mm" (UK local time). Null if the message doesn't exist. */
  timestamp: string | null;
  /** Who sent it, from the real message. A field needs at least one customer quote; staff quotes are supporting context only. */
  sender: Sender | null;
  /** Why the quote failed, if it did. */
  problem?: string;
}

/** An earlier value the customer later changed. */
export interface PastValue<T> {
  value: T;
  evidence: Evidence[];
}

/** Fields staff can approve. */
export type ApprovableField = ProductField | "partner" | "deliveryTown" | "deliveryWeek" | "note";

/**
 * A person's approval of one field, kept as an audit trail.
 * Approval is always of a specific value: when a field has several candidates,
 * the approval is the choice of one of them, never a plain OK.
 */
export interface Approval {
  field: ApprovableField;
  value: string | number;
  /** Who approved it, e.g. "Priya". */
  approvedBy: string;
  /** When, as an ISO date-time. */
  approvedAt: string;
  /** Taps only: the quantity approved with the taps (missing means 1). For a note, value is the note's text. */
  quantity?: number;
  /** Set for approvals saved by the app, so they can be found in the history and withdrawn. */
  id?: string;
}

/**
 * What a person can do with a field right now (worked out by checkField, not the UI).
 *   approve: confirm the value shown (a changed value, or wording that doesn't name the option)
 *   choose:  pick one of the candidates; a plain OK isn't possible
 *   none:    nothing to approve, or approval can't fix it (reason says why, if there's one to give)
 */
export type FieldAction<T> =
  | { kind: "approve"; value: T }
  | { kind: "choose"; options: T[] }
  | { kind: "none"; reason: string | null };

export interface SpecField<T> {
  /** The latest value, or null if the customer hasn't decided. */
  value: T | null;
  status: FieldStatus;
  /** Every quote must pass the evidence check. */
  evidence: Evidence[];
  /** Possible catalogue options when the customer's wording is ambiguous. */
  candidates: T[];
  /** Earlier values, oldest first, when the customer changed their mind. */
  history: PastValue<T>[];
  /** Plain-English reasons staff need to look at this field. */
  problems: string[];
  /** The approval that confirmed this field, if a person approved it. */
  approval: Approval | null;
  /** What a person can do with this field now. */
  action: FieldAction<T>;
}

/** The taps field also has a quantity (a double basin usually has 2 taps). */
export interface TapsField extends SpecField<string> {
  /** How many taps. 1 unless the customer asked for more. */
  quantity: number;
}

/**
 * Product choices. Paint colour, stone top, basin, taps and waste hold the catalogue
 * name exactly as it appears in the sheet (e.g. "Heron Grey"), or the customer's own
 * wording when it doesn't match the catalogue (that field is then never confirmed).
 */
export interface ProductSpec {
  widthMm: SpecField<number>;
  heightMm: SpecField<number>;
  depthMm: SpecField<number>;
  paintColour: SpecField<string>;
  stoneTop: SpecField<string>;
  basin: SpecField<string>;
  taps: TapsField;
  waste: SpecField<string>;
}

export type ProductField = keyof ProductSpec;

export const PRODUCT_FIELDS: readonly ProductField[] = [
  "widthMm",
  "heightMm",
  "depthMm",
  "paintColour",
  "stoneTop",
  "basin",
  "taps",
  "waste",
];

/** Labels staff see, matching the Google Sheet column names. */
export const PRODUCT_FIELD_LABELS: Record<ProductField, string> = {
  widthMm: "Width (mm)",
  heightMm: "Height (mm)",
  depthMm: "Depth (mm)",
  paintColour: "Paint colour",
  stoneTop: "Stone top",
  basin: "Basin",
  taps: "Taps",
  waste: "Waste",
};

/**
 * A note for the sheet's Notes column (e.g. "Wall measures 1320mm per builder"), with the
 * quotes behind it. A note whose quotes fail the evidence check is an unverified suggestion:
 * it only reaches the sheet if a person approves it, and it's never shown as confirmed.
 */
export interface NoteField {
  text: string;
  status: Extract<FieldStatus, "confirmed" | "unverified">;
  evidence: Evidence[];
  problems: string[];
  /** A person's approval of this exact text, if any. */
  approval: Approval | null;
}

/** Order details that aren't product choices but belong in the sheet. */
export interface OrderDetails {
  customer: string;
  /** First contact channel. */
  channel: Channel | null;
  /** Referring partner, used for commission. */
  partner: SpecField<string>;
  /** Town only in the prototype. */
  deliveryTown: SpecField<string>;
  /** Customer's wording, e.g. "the week of 18 January". */
  deliveryWeek: SpecField<string>;
  /**
   * Extra details for the Notes column. The taps quantity isn't kept here: it comes from
   * the taps field (see sheetNotes).
   */
  notes: NoteField[];
}

export interface OrderSpec {
  product: ProductSpec;
  details: OrderDetails;
}

/** A field with nothing decided yet. */
export function emptyField<T>(): SpecField<T> {
  return { value: null, status: "missing", evidence: [], candidates: [], history: [], problems: [], approval: null, action: { kind: "none", reason: null } };
}
