/**
 * Checks one field of the model's proposal and decides its status.
 *
 * Runs, in order: the evidence check (latest value and every earlier value), the
 * catalogue check, the support check (customer's words, with the negation guard),
 * the history checks, then any approval. See status.ts for how these combine.
 */

import { checkDepth, checkHeight, checkOption, checkWidth, type CheckResult, type OptionField } from "@/lib/catalogue/check";
import type { Message } from "@/lib/conversation/types";
import { checkEvidence, type EvidenceResult, type ProposedQuote, type QuoteCheck } from "@/lib/evidence/check";
import {
  checkNumberSupport,
  checkOptionSupport,
  checkQuantitySupport,
  containsPhrase,
  suggestCandidates,
} from "@/lib/evidence/support";
import { normaliseText } from "@/lib/text/normalise";
import { decideAction, decideStatus } from "./status";
import type { ApprovableField, Approval, Evidence, SpecField } from "./types";

type Value = string | number;

/** One field as proposed by the model. */
export interface ProposedField<T extends Value> {
  value: T | null;
  evidence: ProposedQuote[];
  /** Options the model thinks the customer might mean. Only catalogue options are kept. */
  candidates?: T[];
  /** Earlier values, oldest first, if the customer changed their mind. */
  history?: { value: T; evidence: ProposedQuote[] }[];
}

/** What kind of field this is, which decides the checks it gets. */
export type FieldKind =
  | { kind: "size"; field: "widthMm" | "heightMm" | "depthMm" }
  | { kind: "option"; field: OptionField }
  /** Free text that must appear in the customer's words, e.g. a town. */
  | { kind: "mentioned-text" }
  /** Free text checked by evidence only, e.g. "the week of 18 January". */
  | { kind: "text" };

export interface FieldOptions {
  /** The field's name in staff wording, e.g. "width". */
  name: string;
  approvalField: ApprovableField;
  /** All approvals so far (the audit trail); the latest one for this field is used. */
  approvals?: Approval[];
  /** Problems from rules involving other fields (e.g. double basin width). No approval can clear these. */
  ruleProblems?: string[];
  /** Expectations involving other fields (e.g. a double basin usually has 2 taps). An approval clears these. */
  ruleReviews?: string[];
  /**
   * Taps only: the quantity (1 if the customer didn't say). A quantity above 1 must be in the
   * customer's words, and an approval only applies if it was given for the same quantity.
   */
  quantity?: number;
}

const SIZE_CHECKS: Record<"widthMm" | "heightMm" | "depthMm", (mm: number) => CheckResult> = {
  widthMm: checkWidth,
  heightMm: checkHeight,
  depthMm: checkDepth,
};

export function sameValue(a: Value, b: Value): boolean {
  if (typeof a === "number" || typeof b === "number") return Number(a) === Number(b);
  return normaliseText(a) === normaliseText(b);
}

/** "2026-11-11T14:22" → "11 Nov 14:22". */
export function formatTimestamp(timestamp: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(timestamp ?? "");
  if (!m) return "unknown time";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[4]}`;
}

export function toEvidence(q: QuoteCheck): Evidence {
  return {
    quote: q.quote,
    messageId: q.messageId,
    verified: q.ok,
    timestamp: q.timestamp,
    sender: q.sender,
    ...(q.problem ? { problem: q.problem } : {}),
  };
}

/** Position of the latest verified quote (of any sender if customerOnly is false). */
function latestMessageIndex(result: EvidenceResult, messages: Message[], customerOnly: boolean): number {
  return Math.max(
    -1,
    ...result.quotes
      .filter((q) => q.ok && (!customerOnly || q.sender === "customer"))
      .map((q) => messages.findIndex((m) => m.id === q.messageId)),
  );
}

function latestApproval(approvals: Approval[], field: ApprovableField): Approval | null {
  const forField = approvals.filter((a) => a.field === field);
  forField.sort((a, b) => a.approvedAt.localeCompare(b.approvedAt));
  return forField[forField.length - 1] ?? null;
}

export function checkField<T extends Value>(
  kind: FieldKind,
  proposed: ProposedField<T>,
  messages: Message[],
  options: FieldOptions,
): SpecField<T> {
  const format = (v: Value) => (kind.kind === "size" ? `${v} mm` : String(v));
  const evidence = checkEvidence(proposed.evidence, messages);
  const history = (proposed.history ?? []).map((h) => ({ value: h.value, check: checkEvidence(h.evidence, messages) }));
  const customerQuotes = evidence.customerQuotes;

  let value: T | null = proposed.value;
  let candidates: T[] = [];
  /** This field's own problems that no approval can clear (catalogue, history order). */
  const blocking: string[] = [];
  const review: string[] = [];

  // --- Candidates and checks on the latest value ---
  if (value === null) {
    if (kind.kind === "option" && (customerQuotes.length > 0 || (proposed.candidates ?? []).length > 0)) {
      candidates = suggestCandidates(kind.field, customerQuotes, (proposed.candidates ?? []).map(String)) as T[];
    }
    if (kind.kind === "size") {
      candidates = (proposed.candidates ?? []).filter((c) => SIZE_CHECKS[kind.field](Number(c)).ok);
    }
    if (candidates.length > 0) {
      review.push(`The customer's words could mean ${candidates.map(format).join(" or ")}. Please choose one.`);
    }
  } else if (kind.kind === "option") {
    const catalogueResult = checkOption(kind.field, String(value));
    if (!catalogueResult.ok) blocking.push(catalogueResult.problem);
    const support = checkOptionSupport(kind.field, String(value), customerQuotes, (proposed.candidates ?? []).map(String));
    review.push(...support.problems);
    candidates = support.candidates as T[];
  } else if (kind.kind === "size") {
    const catalogueResult = SIZE_CHECKS[kind.field](Number(value));
    if (!catalogueResult.ok) {
      blocking.push(catalogueResult.problem);
      candidates = catalogueResult.candidates as T[];
    }
    review.push(...checkNumberSupport(options.name, Number(value), customerQuotes).problems);
  } else if (kind.kind === "mentioned-text") {
    if (!customerQuotes.some((q) => containsPhrase(q, String(value)))) {
      review.push(`The customer's words don't mention "${value}".`);
    }
  }

  // --- Quantity (taps) and expectations involving other fields ---
  if (options.quantity !== undefined && value !== null) {
    review.push(...checkQuantitySupport(options.quantity, customerQuotes).problems);
  }
  review.push(...(options.ruleReviews ?? []));

  // --- Earlier values (customer changed their mind) ---
  const evidenceProblems = [...evidence.problems];
  for (const h of history) {
    evidenceProblems.push(...h.check.problems.map((p) => `Earlier value ${format(h.value)}: ${p}`));
    const shown = h.check.quotes.find((q) => q.ok && q.sender === "customer") ?? h.check.quotes[0];
    review.push(
      `Changed: was ${format(h.value)}` +
        (shown ? ` (${formatTimestamp(shown.timestamp)}, "${shown.quote}")` : "") +
        `. Please approve the new value.`,
    );
    if (value !== null && latestMessageIndex(h.check, messages, false) > latestMessageIndex(evidence, messages, true)) {
      blocking.push(
        `The earlier value ${format(h.value)} comes from a later message than ${format(value)}. Check which is the customer's latest choice.`,
      );
    }
  }
  const evidenceOk = (value === null && candidates.length === 0 ? true : evidence.ok) && history.every((h) => h.check.ok);

  // --- Approval ---
  // Not considered while the field has its own blocking problem (e.g. a size we don't make).
  // Rule problems (which depend on other fields) still keep the field in conflict afterwards.
  const approval = latestApproval(options.approvals ?? [], options.approvalField);
  let applied: Approval | null = null;
  if (approval && evidenceOk && blocking.length === 0) {
    const sameQuantity = options.quantity === undefined || (approval.quantity ?? 1) === options.quantity;
    const matches =
      sameQuantity &&
      (candidates.length > 0
        ? candidates.some((c) => sameValue(c, approval.value))
        : value !== null && sameValue(value, approval.value));
    if (matches) {
      applied = approval;
      // When the approval is a choice between candidates, the chosen candidate becomes the value.
      value = (candidates.find((c) => sameValue(c, approval.value)) ?? value) as T | null;
    } else {
      review.push(
        `An earlier approval (${format(approval.value)}` +
          (options.quantity !== undefined ? ` x${approval.quantity ?? 1}` : "") +
          `, by ${approval.approvedBy}) doesn't match the current value, so it no longer applies.`,
      );
    }
  }

  blocking.push(...(options.ruleProblems ?? []));

  const status = decideStatus({
    hasValue: value !== null,
    hasCandidates: candidates.length > 0,
    evidenceOk,
    blockingProblems: blocking,
    reviewReasons: review,
    approved: applied !== null,
  });

  const action = decideAction({
    value,
    candidates,
    evidenceOk,
    blockingProblems: blocking,
    reviewReasons: review,
    approved: applied !== null,
  });

  const confirmedOrMissing = status === "confirmed" || status === "missing";
  return {
    value,
    status,
    evidence: evidence.quotes.map(toEvidence),
    candidates: status === "confirmed" ? [] : candidates,
    history: history.map((h) => ({ value: h.value, evidence: h.check.quotes.map(toEvidence) })),
    problems: confirmedOrMissing ? [] : [...evidenceProblems, ...blocking, ...review],
    approval: applied,
    action,
  };
}
