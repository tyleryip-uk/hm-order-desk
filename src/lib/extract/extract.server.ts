/**
 * The only place the Order Desk calls Claude. Server only: importing this from browser
 * code fails the build, so the API key never leaves the server.
 *
 * Today only `npm run record-fixtures` calls it; the replies are checked by read-response.ts.
 * No fallback model: if Claude refuses or the API fails, the caller shows a clear error and
 * the order stays in "Needs review". The SDK's default retries stay on (up to 2, for rate
 * limits and server errors: same request, same model), and each retry is logged.
 * Nothing is saved, sent or written to the sheet here.
 */

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getModel } from "@/lib/config";
import type { Conversation } from "@/lib/conversation/types";
import { buildExtractionRequest } from "./prompt";
import { retryLogger } from "./retry-log";

/** Sends one conversation to Claude and returns the raw reply. Throws on API errors. */
export async function requestExtraction(conversation: Conversation, model: string = getModel()): Promise<Anthropic.Message> {
  // Reads ANTHROPIC_API_KEY from the environment (.env.local). Never pass a key in code.
  const client = new Anthropic({ logLevel: "info", logger: retryLogger() });
  return client.messages.create(buildExtractionRequest(conversation, model));
}
