/**
 * The only place the Order Desk calls Claude. Server only: importing this from browser
 * code fails the build, so the API key never leaves the server.
 *
 * No fallback model: if Claude refuses or the API fails, the result is a clear error and
 * the order stays in "Needs review". The SDK's default retries stay on (up to 2, for rate
 * limits and server errors: same request, same model), and each retry is logged.
 * Nothing is saved, sent or written to the sheet here.
 */

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getModel } from "@/lib/config";
import type { Conversation } from "@/lib/conversation/types";
import type { Approval } from "@/lib/spec/types";
import { buildExtractionRequest } from "./prompt";
import { describeApiError } from "./api-errors";
import { extractionFromReply, type ExtractionResult } from "./read-response";
import { retryLogger } from "./retry-log";

/** Sends one conversation to Claude and returns the raw reply. Throws on API errors. */
export async function requestExtraction(conversation: Conversation, model: string = getModel()): Promise<Anthropic.Message> {
  // Reads ANTHROPIC_API_KEY from the environment (.env.local). Never pass a key in code.
  const client = new Anthropic({ logLevel: "info", logger: retryLogger() });
  return client.messages.create(buildExtractionRequest(conversation, model));
}

/** Extracts and checks the order spec for one conversation. Never throws. */
export async function extractOrderSpec(conversation: Conversation, approvals: Approval[] = []): Promise<ExtractionResult> {
  const model = getModel();
  try {
    const reply = await requestExtraction(conversation, model);
    return extractionFromReply(reply, conversation, approvals);
  } catch (error) {
    return { ok: false, error: describeApiError(error), model };
  }
}
