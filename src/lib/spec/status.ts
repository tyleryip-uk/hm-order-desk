/**
 * Basic status rule for one field. The model only proposes; this decides.
 *
 *   1. No value                                  → missing
 *   2. Any quote fails the evidence check        → unverified
 *   3. Words don't support the value, or the
 *      catalogue check found a problem           → conflict (with candidates)
 *   4. Otherwise                                 → confirmed
 *
 * Step 5 adds earlier values (customer changed their mind) and the order summary.
 */

import type { Message } from "@/lib/conversation/types";
import { checkDepth, checkHeight, checkOption, checkWidth, type CheckResult } from "@/lib/catalogue/check";
import { checkEvidence, type ProposedQuote, type QuoteCheck } from "@/lib/evidence/check";
import { checkNumberSupport, checkOptionSupport } from "@/lib/evidence/support";
import { PRODUCT_FIELD_LABELS, type FieldStatus, type ProductField } from "./types";

export interface StatusDecision {
  status: FieldStatus;
  problems: string[];
  candidates: string[];
}

export function decideStatus(input: {
  hasValue: boolean;
  evidenceOk: boolean;
  supported: boolean;
  problems: string[];
  candidates: string[];
}): StatusDecision {
  const { problems, candidates } = input;
  if (!input.hasValue) return { status: "missing", problems: [], candidates };
  if (!input.evidenceOk) return { status: "unverified", problems, candidates };
  if (!input.supported || problems.length > 0) return { status: "conflict", problems, candidates };
  return { status: "confirmed", problems: [], candidates: [] };
}

export interface ProposedProductField {
  field: ProductField;
  value: string | number | null;
  evidence: ProposedQuote[];
  /** Options the model thinks the customer might mean. Only catalogue options are kept. */
  candidates?: string[];
}

export interface CheckedProductField extends StatusDecision {
  field: ProductField;
  value: string | number | null;
  /** Quotes with sender and timestamp taken from the real messages. */
  evidence: QuoteCheck[];
}

const SIZE_CHECKS: Partial<Record<ProductField, (mm: number) => CheckResult>> = {
  widthMm: checkWidth,
  heightMm: checkHeight,
  depthMm: checkDepth,
};

/**
 * Runs the evidence, support and catalogue checks on one product field and decides its status.
 * Rules involving several fields (e.g. double basin width) are passed in as extraProblems.
 */
export function checkProductField(
  proposed: ProposedProductField,
  messages: Message[],
  extraProblems: string[] = [],
): CheckedProductField {
  const { field, value } = proposed;
  const evidence = checkEvidence(proposed.evidence, messages);
  const base = { field, value, evidence: evidence.quotes };

  if (value === null) {
    return { ...base, ...decideStatus({ hasValue: false, evidenceOk: true, supported: true, problems: [], candidates: [] }) };
  }

  const sizeCheck = SIZE_CHECKS[field];
  let catalogueResult: CheckResult;
  let support;
  if (sizeCheck) {
    const mm = Number(value);
    catalogueResult = sizeCheck(mm);
    support = checkNumberSupport(PRODUCT_FIELD_LABELS[field].replace(" (mm)", ""), mm, evidence.customerQuotes);
  } else {
    const optionField = field as Exclude<ProductField, "widthMm" | "heightMm" | "depthMm">;
    catalogueResult = checkOption(optionField, String(value));
    support = checkOptionSupport(optionField, String(value), evidence.customerQuotes, proposed.candidates ?? []);
  }

  const problems = [
    ...evidence.problems,
    ...(catalogueResult.ok ? [] : [catalogueResult.problem]),
    ...support.problems,
    ...extraProblems,
  ];
  const candidates = sizeCheck
    ? (catalogueResult.ok ? [] : catalogueResult.candidates.map(String))
    : support.candidates;

  return {
    ...base,
    ...decideStatus({ hasValue: true, evidenceOk: evidence.ok, supported: support.supported, problems, candidates }),
  };
}
