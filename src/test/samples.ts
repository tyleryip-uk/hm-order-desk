/** Test helper: the parsed sample conversations from data/conversations. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseConversation } from "@/lib/conversation/parse";
import type { Conversation } from "@/lib/conversation/types";
import { CONVERSATIONS_DIR, SAMPLE_ORDERS, type SampleName } from "@/lib/orders/samples";

export function sampleConversation(name: SampleName): Conversation {
  const order = SAMPLE_ORDERS.find((o) => o.short === name)!;
  return parseConversation(readFileSync(join(process.cwd(), CONVERSATIONS_DIR, order.conversationFile), "utf8"));
}
