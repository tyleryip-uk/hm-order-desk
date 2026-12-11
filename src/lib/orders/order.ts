/**
 * One order: its conversation and the checked result of Claude's (recorded) reply.
 * Pure: takes the file contents, so tests can feed in broken files.
 *
 * Anything that goes wrong (a conversation that can't be read, a reply file that isn't
 * valid) gives an order in "Needs review" with a plain-English reason, never a crash.
 */

import { parseConversation } from "@/lib/conversation/parse";
import type { Conversation } from "@/lib/conversation/types";
import { extractionFromReply, NEEDS_REVIEW, type ExtractionReply, type ExtractionResult } from "@/lib/extract/read-response";
import type { Approval } from "@/lib/spec/types";

export interface Order {
  id: string;
  conversation: Conversation;
  result: ExtractionResult;
}

/**
 * The files behind one order. The pages send these to the browser, which builds the order
 * with the approvals saved there (prototype only: a real version would keep approvals on
 * the server and build the order there).
 */
export interface OrderFiles {
  id: string;
  conversationText: string | null;
  replyText: string | null;
}

/** Builds the order from its files and the approvals in its log (withdrawn ones left out). */
export function buildOrderFromFiles(files: OrderFiles, approvals: Approval[] = []): Order {
  return buildOrder(files.id, files.conversationText, files.replyText, approvals);
}

const EMPTY_CONVERSATION: Conversation = { customer: null, channel: null, messages: [] };

function looksLikeReply(value: unknown): value is ExtractionReply {
  if (value === null || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return Array.isArray(v.content) && typeof v.model === "string";
}

export function buildOrder(
  id: string,
  conversationText: string | null,
  replyText: string | null,
  approvals: Approval[] = [],
): Order {
  let conversation: Conversation;
  try {
    if (conversationText === null) throw new Error("missing");
    conversation = parseConversation(conversationText);
  } catch {
    return {
      id,
      conversation: EMPTY_CONVERSATION,
      result: { ok: false, error: `The conversation for this order couldn't be read. ${NEEDS_REVIEW}`, model: null },
    };
  }

  let reply: unknown = null;
  try {
    reply = replyText === null ? null : JSON.parse(replyText);
  } catch {
    reply = null;
  }
  if (!looksLikeReply(reply)) {
    return {
      id,
      conversation,
      result: { ok: false, error: `Claude's saved answer for this order couldn't be read. ${NEEDS_REVIEW}`, model: null },
    };
  }

  return { id, conversation, result: extractionFromReply(reply, conversation, approvals) };
}

/** Time of the latest customer message ("YYYY-MM-DDTHH:mm…"), or null if there isn't one. */
export function lastCustomerMessageAt(conversation: Conversation): string | null {
  const times = conversation.messages.filter((m) => m.sender === "customer").map((m) => m.timestamp);
  return times.length > 0 ? times.reduce((a, b) => (b > a ? b : a)) : null;
}
