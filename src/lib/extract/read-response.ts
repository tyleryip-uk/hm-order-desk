/**
 * Reads Claude's reply and turns it into a checked order spec, or a clear error.
 * Pure: no API calls. Used by extract.server.ts and by the tests (with recorded replies).
 *
 * Any failure (a refusal, a cut-off reply, no tool call, an answer that doesn't fit the
 * schema, an API error) stops here with a plain-English message, and the order stays in
 * "Needs review". Every result records which model produced it.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { Conversation } from "@/lib/conversation/types";
import { buildOrderSpec, type OrderProposal } from "@/lib/spec/build";
import type { Approval, OrderSpec } from "@/lib/spec/types";
import { TOOL_NAME } from "./prompt";
import { parseProposal } from "./schema";

export type ExtractionResult =
  | {
      ok: true;
      spec: OrderSpec;
      proposal: OrderProposal;
      /** The model that produced this result, as Claude reported it. */
      model: string;
    }
  | {
      ok: false;
      /** Plain-English message for staff. */
      error: string;
      /** The model that was asked (null if the request never reached Claude). */
      model: string | null;
    };

export const NEEDS_REVIEW = 'The order stays in "Needs review": please read the conversation yourself.';

/** The parts of Claude's reply we use. */
export type ExtractionReply = Pick<Anthropic.Message, "content" | "stop_reason" | "model">;

export type ReadResult = { ok: true; proposal: OrderProposal; model: string } | { ok: false; error: string; model: string };

export function readExtractionReply(reply: ExtractionReply): ReadResult {
  const model = reply.model;
  const fail = (problem: string): ReadResult => ({ ok: false, error: `${problem} ${NEEDS_REVIEW}`, model });

  if (reply.stop_reason === "refusal") return fail("Claude declined to read this conversation.");
  if (reply.stop_reason === "max_tokens") return fail("Claude's answer was cut off before it finished.");
  if (reply.stop_reason !== "tool_use" && reply.stop_reason !== "end_turn") {
    return fail(`Claude stopped before giving an answer (${reply.stop_reason ?? "no reason given"}).`);
  }

  const calls = reply.content.filter(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use" && block.name === TOOL_NAME,
  );
  if (calls.length === 0) return fail("Claude didn't return an order spec.");
  if (calls.length > 1) return fail("Claude returned more than one order spec.");

  const parsed = parseProposal(calls[0].input);
  if (!parsed.ok) {
    const shown = parsed.problems.slice(0, 5).join("; ");
    const more = parsed.problems.length > 5 ? ` (and ${parsed.problems.length - 5} more)` : "";
    return fail(`Claude's answer isn't in the expected form: ${shown}${more}.`);
  }
  return { ok: true, proposal: parsed.proposal, model };
}

/** Reads the reply, then runs every check (evidence, catalogue, support, history, approvals). */
export function extractionFromReply(
  reply: ExtractionReply,
  conversation: Conversation,
  approvals: Approval[] = [],
): ExtractionResult {
  const read = readExtractionReply(reply);
  if (!read.ok) return read;
  return { ok: true, proposal: read.proposal, model: read.model, spec: buildOrderSpec(read.proposal, conversation, approvals) };
}

/**
 * A plain-English message for an error thrown while calling Claude. Never includes the
 * API key or the raw error text (which could contain request details).
 */
export function describeApiError(error: unknown): string {
  let problem: string;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    problem = "The Order Desk couldn't sign in to Claude: the API key is wrong or has no access.";
  } else if (error instanceof Anthropic.RateLimitError) {
    problem = "Claude is getting too many requests right now. Try again in a minute.";
  } else if (error instanceof Anthropic.APIConnectionTimeoutError) {
    problem = "Claude took too long to answer.";
  } else if (error instanceof Anthropic.APIConnectionError) {
    problem = "The Order Desk couldn't reach Claude (network problem).";
  } else if (error instanceof Anthropic.InternalServerError) {
    problem = `Claude had a problem on its side (error ${error.status}). Try again later.`;
  } else if (error instanceof Anthropic.APIError) {
    problem = `Claude rejected the request (error ${error.status ?? "unknown"}).`;
  } else if (error instanceof Anthropic.CredentialsError) {
    problem = "The Order Desk isn't set up to use Claude: the API key is missing.";
  } else {
    problem = "Something went wrong while asking Claude.";
  }
  return `${problem} ${NEEDS_REVIEW}`;
}
