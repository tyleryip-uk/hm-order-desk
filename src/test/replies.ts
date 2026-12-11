/**
 * Test helpers: Claude replies built by hand, so tests never call the live API.
 * Recorded real replies live in data/recorded-replies (see scripts/record-fixtures.ts).
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { TOOL_NAME } from "@/lib/extract/prompt";
import type { ExtractionReply } from "@/lib/extract/read-response";
import type { ProposalInput } from "@/lib/extract/schema";
import type { OrderProposal } from "@/lib/spec/build";
import { RECORDED_REPLIES_DIR, replyFile } from "@/lib/orders/samples";
import type { ProposedField } from "@/lib/spec/field";

function fieldInput<T extends string | number>(f: ProposedField<T>) {
  return { value: f.value, evidence: f.evidence, candidates: f.candidates ?? [], history: f.history ?? [] };
}

/** A hand-written proposal in the exact form the tool asks Claude for (every key present). */
export function toToolInput(p: OrderProposal): ProposalInput {
  const { product } = p;
  return {
    product: {
      widthMm: fieldInput(product.widthMm),
      heightMm: fieldInput(product.heightMm),
      depthMm: fieldInput(product.depthMm),
      paintColour: fieldInput(product.paintColour),
      stoneTop: fieldInput(product.stoneTop),
      basin: fieldInput(product.basin),
      taps: { choice: fieldInput(product.taps), quantity: product.taps.quantity ?? null },
      waste: fieldInput(product.waste),
    },
    partner: fieldInput(p.partner),
    deliveryTown: fieldInput(p.deliveryTown),
    deliveryWeek: fieldInput(p.deliveryWeek),
    notes: p.notes.map((n) => ({ text: n.text, evidence: n.evidence })),
  };
}

export function toolCall(input: unknown, name: string = TOOL_NAME): Anthropic.ContentBlock {
  return { type: "tool_use", id: "toolu_test", name, input } as Anthropic.ContentBlock;
}

/** A reply that calls the tool once with the given input. */
export function fakeReply(input: unknown, overrides: Partial<ExtractionReply> = {}): ExtractionReply {
  return { model: "claude-opus-5-5", stop_reason: "tool_use", content: [toolCall(input)], ...overrides };
}

export const RECORDED = ["emma", "raj", "sophie", "daniel"] as const;

/** A real reply recorded by scripts/record-fixtures.ts. */
export function recordedReply(name: (typeof RECORDED)[number]): Anthropic.Message {
  return JSON.parse(readFileSync(join(process.cwd(), RECORDED_REPLIES_DIR, replyFile(name)), "utf8"));
}
