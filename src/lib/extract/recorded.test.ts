/**
 * Real Claude replies, recorded by `npm run record-fixtures`, run through every check.
 * Whether each result matches the expected outcome is reviewed separately (step 7); these
 * tests hold the trust rules, whatever the model answered.
 */

import { describe, expect, it } from "vitest";
import { PRODUCT_FIELDS, type SpecField } from "@/lib/spec/types";
import { RECORDED, recordedReply } from "@/test/replies";
import { sampleConversation } from "@/test/samples";
import { extractionFromReply } from "./read-response";

describe.each(RECORDED)("recorded reply: %s", (name) => {
  const reply = recordedReply(name);
  const result = extractionFromReply(reply, sampleConversation(name));

  it("fits the schema and records which model produced it", () => {
    expect(result.ok).toBe(true);
    expect(result.model).toBe(reply.model);
    expect(result.model).toMatch(/^claude-/);
  });

  it("only confirms fields backed by verified quotes, including the customer's own words", () => {
    if (!result.ok) return;
    const { product, details } = result.spec;
    const fields: [string, SpecField<unknown>][] = [
      ...PRODUCT_FIELDS.map((f) => [f, product[f]] as [string, SpecField<unknown>]),
      ["partner", details.partner],
      ["deliveryTown", details.deliveryTown],
      ["deliveryWeek", details.deliveryWeek],
    ];
    for (const [field, f] of fields.filter(([, f]) => f.status === "confirmed")) {
      expect(f.value, field).not.toBeNull();
      expect(f.evidence.length, field).toBeGreaterThan(0);
      expect(f.evidence.every((e) => e.verified), field).toBe(true);
      expect(f.evidence.some((e) => e.sender === "customer"), field).toBe(true);
    }
  });
});
