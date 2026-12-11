/**
 * The shape Claude must use for its answer (Trust rule 5: model output is untrusted).
 *
 * The same Zod schema is used twice: turned into the JSON schema of the strict
 * record_order_spec tool, and used to validate whatever Claude actually returns.
 *
 * Claude only proposes values and quotes. It never sets a status, a sender or a time:
 * our checks decide the status, and the parsed conversation gives sender and time.
 */

import { z } from "zod";
import { transformJSONSchema } from "@anthropic-ai/sdk/lib/transform-json-schema";
import type { OrderProposal } from "@/lib/spec/build";

const quote = z
  .object({
    quote: z.string().describe("Words copied exactly from one message."),
    messageId: z.string().describe('The id of the message the words come from, e.g. "m3".'),
  })
  .strict();

/**
 * One field. Every field uses one of two shared shapes (number or text) so the tool's
 * schema stays small enough for strict mode: the shapes are defined once and referenced.
 * What each field means is explained in the system prompt.
 */
function field<T extends z.ZodType<string | number>>(value: T) {
  return z
    .object({
      value: value
        .nullable()
        .describe("The customer's latest choice. Null if they haven't decided, or their words fit more than one option."),
      evidence: z.array(quote).describe("Quotes that show the value. At least one must be the customer's own words."),
      candidates: z
        .array(value)
        .describe("Only when value is null because the wording is ambiguous: the catalogue options the customer might mean."),
      history: z
        .array(z.object({ value, evidence: z.array(quote) }).strict())
        .describe("Earlier choices the customer later changed, oldest first, each with its own quotes."),
    })
    .strict();
}

const sizeField = field(z.number().int());
const textField = field(z.string());

export const proposalSchema = z
  .object({
    product: z
      .object({
        widthMm: sizeField,
        heightMm: sizeField,
        depthMm: sizeField,
        paintColour: textField,
        stoneTop: textField,
        basin: textField,
        taps: z
          .object({
            choice: textField,
            quantity: z
              .number()
              .int()
              .min(1)
              .nullable()
              .describe('How many taps, only if the customer says (e.g. "x2"). Null otherwise.'),
          })
          .strict(),
        waste: textField,
      })
      .strict(),
    partner: textField,
    deliveryTown: textField,
    deliveryWeek: textField,
    notes: z
      .array(
        z
          .object({
            text: z.string().describe("The note, a few words."),
            evidence: z.array(quote).describe("Quotes that show the note. At least one must be the customer's own words."),
          })
          .strict(),
      )
      .describe("Other details the workshop needs that don't fit a field. Not the taps quantity."),
  })
  .strict();

export type ProposalInput = z.infer<typeof proposalSchema>;

/**
 * JSON schema for the tool, in the form strict tool use accepts. Constraints the API
 * doesn't support (like minimum) are moved into descriptions; parseProposal still enforces them.
 */
export function proposalJsonSchema(): Record<string, unknown> {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(proposalSchema, { reused: "ref" }) as Record<string, unknown>;
  void _ignored;
  return transformJSONSchema(schema);
}

export type ParseResult = { ok: true; proposal: OrderProposal } | { ok: false; problems: string[] };

/** Validates Claude's tool input. Never throws. */
export function parseProposal(input: unknown): ParseResult {
  const result = proposalSchema.safeParse(input);
  if (!result.success) {
    return {
      ok: false,
      problems: result.error.issues.map((i) => `${i.path.join(".") || "answer"}: ${i.message}`),
    };
  }
  const { taps, ...product } = result.data.product;
  return { ok: true, proposal: { ...result.data, product: { ...product, taps: { ...taps.choice, quantity: taps.quantity } } } };
}
