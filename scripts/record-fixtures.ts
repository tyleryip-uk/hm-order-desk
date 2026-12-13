/**
 * Records Claude's replies for the four sample conversations as test fixtures.
 *
 *   npm run record-fixtures
 *
 * Calls the live API (costs money): run it by hand only, never from tests.
 * Saves only the response body (which includes the model that answered) to
 * data/recorded-replies/<name>.json: never headers, request ids or the API key. The app's
 * sample orders and the tests both use these recordings.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { getModel } from "@/lib/config";
import { requestExtraction } from "@/lib/extract/extract.server";
import { describeApiError } from "@/lib/extract/api-errors";
import { readExtractionReply } from "@/lib/extract/read-response";
import { parseConversation } from "@/lib/conversation/parse";
import { CONVERSATIONS_DIR, RECORDED_REPLIES_DIR, replyFile, SAMPLE_ORDERS, type SampleName } from "@/lib/orders/samples";

function sampleConversation(name: SampleName) {
  const order = SAMPLE_ORDERS.find((o) => o.short === name)!;
  return parseConversation(readFileSync(join(process.cwd(), CONVERSATIONS_DIR, order.conversationFile), "utf8"));
}

const NAMES = SAMPLE_ORDERS.map((o) => o.short);
const OUT_DIR = join(process.cwd(), RECORDED_REPLIES_DIR);

async function main() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    console.error("Couldn't read .env.local. Copy .env.example to .env.local and add ANTHROPIC_API_KEY.");
    process.exit(1);
  }
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) {
    console.error("ANTHROPIC_API_KEY isn't set in .env.local.");
    process.exit(1);
  }

  console.log(`Model asked: ${getModel()}`);
  mkdirSync(OUT_DIR, { recursive: true });
  let failures = 0;

  for (const name of NAMES) {
    try {
      const reply = await requestExtraction(sampleConversation(name));
      // JSON.stringify keeps only the body's own fields (the SDK's request id is hidden from it).
      const body = JSON.stringify(reply, null, 2) + "\n";
      if (body.includes(key)) throw new Error("Refusing to save: the reply contains the API key.");
      writeFileSync(join(OUT_DIR, replyFile(name)), body);

      const read = readExtractionReply(reply);
      const { input_tokens, output_tokens } = reply.usage;
      console.log(
        `${name}: model ${reply.model}, stopped with ${reply.stop_reason}, ${input_tokens} in / ${output_tokens} out tokens: ` +
          (read.ok ? "answer fits the schema" : read.error),
      );
      if (!read.ok) failures++;
    } catch (error) {
      failures++;
      const isOurs = error instanceof Error && error.message.startsWith("Refusing to save");
      console.error(`${name}: ${isOurs ? error.message : describeApiError(error)}`);
      // For developers: the API's own explanation (its error body never contains the key).
      if (error instanceof Anthropic.APIError && error.error) console.error(`  API says: ${JSON.stringify(error.error)}`);
    }
  }

  process.exit(failures > 0 ? 1 : 0);
}

void main();
