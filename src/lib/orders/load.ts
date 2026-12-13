/**
 * Loads the sample orders from data/ for the pages. Server only.
 *
 * Uses Claude's recorded replies (data/recorded-replies), never the live API: this file
 * doesn't import extract.server.ts, so opening a page can't call Claude.
 */

import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseConversation } from "@/lib/conversation/parse";
import type { OrderFiles } from "./order";
import { replyFile, SAMPLE_ORDERS, type SampleOrder } from "./samples";

// The folders are written out in full (data/conversations, data/recorded-replies, as in
// samples.ts) so the build only bundles those folders with the server code.
function readConversation(file: string): string | null {
  try {
    return readFileSync(join(process.cwd(), "data", "conversations", file), "utf8");
  } catch {
    return null;
  }
}

function readRecordedReply(file: string): string | null {
  try {
    return readFileSync(join(process.cwd(), "data", "recorded-replies", file), "utf8");
  } catch {
    return null;
  }
}

function files(sample: SampleOrder): OrderFiles {
  return {
    id: sample.id,
    conversationText: readConversation(sample.conversationFile),
    replyText: readRecordedReply(replyFile(sample.short)),
  };
}

export function loadSampleOrderFiles(): OrderFiles[] {
  return SAMPLE_ORDERS.map(files);
}

/** The files for the order with this id, or null if there isn't one. */
export function loadSampleOrderFilesById(id: string): OrderFiles | null {
  const sample = SAMPLE_ORDERS.find((o) => o.id === id);
  return sample ? files(sample) : null;
}

/** Just the customer's name, for the page title (reads the conversation only, not the whole order). */
export function loadSampleCustomer(id: string): string | null {
  const sample = SAMPLE_ORDERS.find((o) => o.id === id);
  const text = sample ? readConversation(sample.conversationFile) : null;
  if (text === null) return null;
  try {
    return parseConversation(text).customer;
  } catch {
    return null;
  }
}

export function sampleOrderIds(): string[] {
  return SAMPLE_ORDERS.map((o) => o.id);
}
