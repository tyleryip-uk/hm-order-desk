import { describe, expect, it } from "vitest";
import { danielProposal, emmaProposal, rajProposal, sophieProposal } from "@/test/proposals";
import { toToolInput } from "@/test/replies";
import { parseProposal, proposalJsonSchema } from "./schema";

describe("parseProposal", () => {
  it("accepts the four hand-written proposals in tool form", () => {
    for (const p of [emmaProposal, rajProposal, sophieProposal, danielProposal]) {
      expect(parseProposal(toToolInput(p)).ok).toBe(true);
    }
  });

  it("keeps Sophie's taps quantity", () => {
    const result = parseProposal(toToolInput(sophieProposal));
    expect(result.ok && result.proposal.product.taps.quantity).toBe(2);
  });

  it("rejects an answer with a missing field", () => {
    const input = toToolInput(emmaProposal);
    const { waste: _waste, ...product } = input.product;
    void _waste;
    const result = parseProposal({ ...input, product });
    expect(result).toEqual({ ok: false, problems: [expect.stringContaining("product.waste")] });
  });

  it("rejects a size that isn't a whole number", () => {
    const input = toToolInput(emmaProposal);
    input.product.widthMm.value = 1000.5;
    expect(parseProposal(input).ok).toBe(false);
    expect(parseProposal({ ...input, product: { ...input.product, widthMm: { ...input.product.widthMm, value: "1000mm" } } }).ok).toBe(false);
  });

  it("rejects a taps quantity below 1", () => {
    const input = toToolInput(sophieProposal);
    input.product.taps.quantity = 0;
    expect(parseProposal(input).ok).toBe(false);
  });

  it("rejects extra keys, such as a status the model tried to set", () => {
    const input = toToolInput(emmaProposal);
    const withStatus = { ...input, product: { ...input.product, basin: { ...input.product.basin, status: "confirmed" } } };
    expect(parseProposal(withStatus).ok).toBe(false);
  });

  it("rejects things that aren't an answer at all", () => {
    for (const input of [null, "a string", [], {}]) expect(parseProposal(input).ok).toBe(false);
  });
});

describe("proposalJsonSchema (the tool's schema)", () => {
  /** Walks every object in the schema. */
  function objects(node: unknown, path = "root"): { path: string; schema: Record<string, unknown> }[] {
    if (node === null || typeof node !== "object") return [];
    const schema = node as Record<string, unknown>;
    const own = schema.type === "object" ? [{ path, schema }] : [];
    return [...own, ...Object.entries(schema).flatMap(([k, v]) => objects(v, `${path}.${k}`))];
  }

  it("fits strict tool use: every object is closed and lists all its properties as required", () => {
    const found = objects(proposalJsonSchema());
    expect(found.length).toBeGreaterThan(5);
    for (const { path, schema } of found) {
      expect(schema.additionalProperties, path).toBe(false);
      expect([...(schema.required as string[])].sort(), path).toEqual(Object.keys(schema.properties as object).sort());
    }
  });

  it("stays small: the shared field shapes are defined once and referenced", () => {
    // The API rejected the first version (every field written out in full) as too large for strict mode.
    const schema = proposalJsonSchema();
    expect(Object.keys(schema.$defs as object).length).toBeGreaterThan(0);
    expect(JSON.stringify(schema).length).toBeLessThan(6000);
  });

  it("has no constraints strict mode rejects (they move into descriptions)", () => {
    const text = JSON.stringify(proposalJsonSchema());
    expect(text).not.toMatch(/"(minimum|maximum|minLength|maxLength|\$schema)"/);
  });
});
