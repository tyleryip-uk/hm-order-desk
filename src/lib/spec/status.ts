/**
 * Status rule for one field. The model only proposes; this decides.
 *
 *   1. No value and no candidates                         → missing
 *   2. Any quote fails the evidence check                 → unverified (approval can't change this)
 *   3. A catalogue, rule or order problem                 → conflict   (approval can't change this)
 *   4. Something a person must check (changed value,
 *      ambiguous or unsupported wording), not approved    → conflict
 *   5. Otherwise                                          → confirmed
 */

import type { FieldAction, FieldStatus } from "./types";

export interface StatusInput {
  hasValue: boolean;
  hasCandidates: boolean;
  evidenceOk: boolean;
  /** Problems no approval can clear: catalogue, cross-field rules, history out of order. */
  blockingProblems: string[];
  /** Reasons a person must look before confirming: changed value, unsupported or ambiguous wording. */
  reviewReasons: string[];
  /** True if a valid approval covers this field's current value. */
  approved: boolean;
}

export function decideStatus(input: StatusInput): FieldStatus {
  if (!input.hasValue && !input.hasCandidates) return "missing";
  if (!input.evidenceOk) return "unverified";
  if (input.blockingProblems.length > 0) return "conflict";
  if (!input.hasValue) return "conflict";
  if (input.reviewReasons.length > 0 && !input.approved) return "conflict";
  return "confirmed";
}

export interface ActionInput<T> {
  value: T | null;
  candidates: T[];
  evidenceOk: boolean;
  /** This field's own blocking problems and the rule problems. */
  blockingProblems: string[];
  reviewReasons: string[];
  approved: boolean;
}

export const CANT_APPROVE = {
  unverified: "Approval can't fix this: a quote wasn't found word for word in the conversation. Check with the customer.",
  blocking: "Approval can't fix this: the problem above has to be sorted with the customer first.",
} as const;

/**
 * What a person can do with the field. Follows the same order as decideStatus, so approval
 * is only ever offered where it can make the field confirmed (or settle a choice):
 *
 *   1. Already approved, or no value and no candidates  → none
 *   2. A quote fails the evidence check                  → none (says approval can't fix it)
 *   3. A catalogue, rule or order problem                → none (says approval can't fix it)
 *   4. Candidates                                        → choose one (never a plain OK)
 *   5. A value with something to check                   → approve that value
 *   6. Otherwise (already confirmed)                     → none
 */
export function decideAction<T>(input: ActionInput<T>): FieldAction<T> {
  if (input.approved) return { kind: "none", reason: null };
  if (input.value === null && input.candidates.length === 0) return { kind: "none", reason: null };
  if (!input.evidenceOk) return { kind: "none", reason: CANT_APPROVE.unverified };
  if (input.blockingProblems.length > 0) return { kind: "none", reason: CANT_APPROVE.blocking };
  if (input.candidates.length > 0) return { kind: "choose", options: input.candidates };
  if (input.value !== null && input.reviewReasons.length > 0) return { kind: "approve", value: input.value };
  return { kind: "none", reason: null };
}
