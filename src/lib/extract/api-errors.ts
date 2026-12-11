/**
 * Plain-English messages for errors thrown while calling Claude. Kept apart from
 * read-response.ts so the browser (which rebuilds orders with saved approvals) never
 * loads the Anthropic SDK.
 */

import Anthropic from "@anthropic-ai/sdk";
import { NEEDS_REVIEW } from "./read-response";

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
