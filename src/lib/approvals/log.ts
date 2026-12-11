/**
 * The approval log for one order: an add-only list of what people approved and withdrew.
 * Nothing is ever removed or changed. Withdrawing adds a "withdrawal" entry; the field then
 * goes back to how it was before that approval (or to an earlier approval still in use).
 *
 * Pure: the caller passes in who, when and a new id. Every new entry is checked against
 * the field's current action (see decideAction), so the UI can't approve something the
 * rules don't allow: a value that isn't the one shown, a plain OK where staff must choose,
 * or anything on a field approval can't fix.
 */

import { sameValue } from "@/lib/spec/field";
import { FIELD_LABELS } from "@/lib/spec/labels";
import { PRODUCT_FIELDS, type ApprovableField, type Approval, type OrderSpec, type ProductField, type SpecField } from "@/lib/spec/types";

export interface ApprovalEntry {
  type: "approval";
  id: string;
  field: ApprovableField;
  /** For a note, the note's exact text. */
  value: string | number;
  /** Taps only: the quantity approved with them. */
  quantity?: number;
  /** The candidates staff chose from, if this approval was a choice. */
  choseFrom?: (string | number)[];
  /** The problems staff saw when they approved, for the record. */
  reviewed: string[];
  approvedBy: string;
  /** ISO date-time. */
  approvedAt: string;
}

export interface WithdrawalEntry {
  type: "withdrawal";
  id: string;
  /** The approval being withdrawn. */
  approvalId: string;
  withdrawnBy: string;
  withdrawnAt: string;
}

export type LogEntry = ApprovalEntry | WithdrawalEntry;

/** Who, when and the new entry's id: passed in so these functions stay pure. */
export interface Stamp {
  by: string;
  at: string;
  id: string;
}

export type LogResult = { ok: true; log: LogEntry[]; entry: LogEntry } | { ok: false; problem: string };

type ProductOrDetail = Exclude<ApprovableField, "note">;

export const LOG_PROBLEMS = {
  noName: "Please enter your name first, so the approval shows who made it.",
  notAllowed: "This field can't be approved right now.",
  mustChoose: "Please choose one of the options.",
  wrongValue: "That isn't the value shown, so it can't be approved. Reload the page and try again.",
  noNote: "That note isn't one of the unverified suggestions waiting for approval.",
  noApproval: "That approval wasn't found.",
  alreadyWithdrawn: "That approval has already been withdrawn.",
} as const;

/** Ids of approvals that have been withdrawn. */
function withdrawnIds(log: LogEntry[]): Set<string> {
  return new Set(log.filter((e): e is WithdrawalEntry => e.type === "withdrawal").map((e) => e.approvalId));
}

/** The approvals still in use (not withdrawn), oldest first, for buildOrderSpec. */
export function activeApprovals(log: LogEntry[]): Approval[] {
  const withdrawn = withdrawnIds(log);
  return log
    .filter((e): e is ApprovalEntry => e.type === "approval" && !withdrawn.has(e.id))
    .map((e) => ({
      id: e.id,
      field: e.field,
      value: e.value,
      approvedBy: e.approvedBy,
      approvedAt: e.approvedAt,
      ...(e.quantity !== undefined ? { quantity: e.quantity } : {}),
    }));
}

export function isWithdrawn(log: LogEntry[], approvalId: string): boolean {
  return withdrawnIds(log).has(approvalId);
}

const DETAIL_FIELDS = ["partner", "deliveryTown", "deliveryWeek"] as const;

function isProductOrDetail(field: string): field is ProductOrDetail {
  return (PRODUCT_FIELDS as readonly string[]).includes(field) || (DETAIL_FIELDS as readonly string[]).includes(field);
}

function fieldOf(spec: OrderSpec, field: ProductOrDetail): SpecField<string | number> {
  return (PRODUCT_FIELDS as readonly string[]).includes(field)
    ? spec.product[field as ProductField]
    : spec.details[field as (typeof DETAIL_FIELDS)[number]];
}

/**
 * Approves a field's value, or records the choice of one candidate. `value` must be exactly
 * what the field offers: the value shown for "approve", one of the options for "choose".
 */
export function approveField(log: LogEntry[], spec: OrderSpec, field: string, value: string | number | null, stamp: Stamp): LogResult {
  const by = stamp.by.trim();
  if (by === "") return { ok: false, problem: LOG_PROBLEMS.noName };
  if (!isProductOrDetail(field)) return { ok: false, problem: LOG_PROBLEMS.notAllowed };

  const f = fieldOf(spec, field);
  const action = f.action;
  if (action.kind === "none") return { ok: false, problem: action.reason ?? LOG_PROBLEMS.notAllowed };
  if (value === null || (typeof value === "string" && value.trim() === "")) {
    return { ok: false, problem: action.kind === "choose" ? LOG_PROBLEMS.mustChoose : LOG_PROBLEMS.wrongValue };
  }

  // Store the field's own value (e.g. the catalogue name), not the text the UI sent.
  const allowed = action.kind === "choose" ? action.options : [action.value];
  const match = allowed.find((v) => sameValue(v, value));
  if (match === undefined) return { ok: false, problem: action.kind === "choose" ? LOG_PROBLEMS.mustChoose : LOG_PROBLEMS.wrongValue };

  const entry: ApprovalEntry = {
    type: "approval",
    id: stamp.id,
    field,
    value: match,
    ...(field === "taps" ? { quantity: spec.product.taps.quantity } : {}),
    ...(action.kind === "choose" ? { choseFrom: [...action.options] } : {}),
    reviewed: [...f.problems],
    approvedBy: by,
    approvedAt: stamp.at,
  };
  return { ok: true, log: [...log, entry], entry };
}

/**
 * Approves an unverified note suggestion for the sheet. Only the note's exact text can be
 * approved (no normalising): if the text differs at all, it's a different note.
 */
export function approveNote(log: LogEntry[], spec: OrderSpec, text: string, stamp: Stamp): LogResult {
  const by = stamp.by.trim();
  if (by === "") return { ok: false, problem: LOG_PROBLEMS.noName };

  const note = spec.details.notes.find((n) => n.text === text && n.status === "unverified" && n.approval === null);
  if (!note) return { ok: false, problem: LOG_PROBLEMS.noNote };

  const entry: ApprovalEntry = {
    type: "approval",
    id: stamp.id,
    field: "note",
    value: note.text,
    reviewed: [...note.problems],
    approvedBy: by,
    approvedAt: stamp.at,
  };
  return { ok: true, log: [...log, entry], entry };
}

/** Withdraws an approval by adding a withdrawal entry. The approval itself stays in the log. */
export function withdrawApproval(log: LogEntry[], approvalId: string, stamp: Stamp): LogResult {
  const by = stamp.by.trim();
  if (by === "") return { ok: false, problem: LOG_PROBLEMS.noName };
  if (!log.some((e) => e.type === "approval" && e.id === approvalId)) return { ok: false, problem: LOG_PROBLEMS.noApproval };
  if (isWithdrawn(log, approvalId)) return { ok: false, problem: LOG_PROBLEMS.alreadyWithdrawn };

  const entry: WithdrawalEntry = { type: "withdrawal", id: stamp.id, approvalId, withdrawnBy: by, withdrawnAt: stamp.at };
  return { ok: true, log: [...log, entry], entry };
}

/** "Paint colour", or "Note" for a note. */
export function approvalFieldLabel(field: ApprovableField): string {
  return field === "note" ? "Note for the sheet" : FIELD_LABELS[field];
}
