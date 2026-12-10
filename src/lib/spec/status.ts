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

import type { FieldStatus } from "./types";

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
