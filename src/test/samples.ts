/** Test helper: the parsed sample conversations from data/conversations. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseConversation } from "@/lib/conversation/parse";
import type { Conversation } from "@/lib/conversation/types";

const FILES = {
  emma: "01_emma-clarke_email.txt",
  raj: "02_raj-patel_whatsapp.txt",
  sophie: "03_sophie-turner_email.txt",
  daniel: "04_daniel-okafor_instagram-and-email.txt",
} as const;

export function sampleConversation(name: keyof typeof FILES): Conversation {
  return parseConversation(readFileSync(join(process.cwd(), "data/conversations", FILES[name]), "utf8"));
}
