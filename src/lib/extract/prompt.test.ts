import { describe, expect, it } from "vitest";
import { catalogue } from "@/lib/catalogue/catalogue";
import { sampleConversation } from "@/test/samples";
import { buildExtractionRequest, catalogueForPrompt, formatConversation, TOOL_NAME } from "./prompt";

describe("formatConversation", () => {
  const text = formatConversation(sampleConversation("raj"));

  it("numbers every message and says who sent it", () => {
    expect(text).toContain('<message id="m1" from="customer" name="Raj Patel" sent="2026-11-18T08:47:03" channel="WhatsApp">');
    expect(text).toContain('<message id="m3" from="Hollins & Marsh staff" name="Hollins & Marsh"');
    expect(text).toContain("colour wise the dark green one from your post");
  });

  it("names the customer and leaves out the file's 'Expected outcome' line", () => {
    expect(text.startsWith("Customer: Raj Patel")).toBe(true);
    expect(text).not.toContain("Expected outcome");
  });

  it("includes email subjects", () => {
    expect(formatConversation(sampleConversation("emma"))).toContain("Subject: Vanity unit for our main bathroom");
  });
});

describe("catalogueForPrompt", () => {
  const text = catalogueForPrompt();

  it("lists every catalogue option by its exact name", () => {
    const names = [
      ...catalogue.paint_colours,
      ...catalogue.stone_tops,
      ...catalogue.basins,
      ...catalogue.taps,
      ...catalogue.wastes,
      ...catalogue.partners,
    ].map((o) => o.name);
    for (const name of names) expect(text, name).toContain(name);
  });

  it("gives the size rules and the double basin's rules", () => {
    expect(text).toContain("Width: 500 to 1800 mm, in steps of 50 mm");
    expect(text).toContain("Double Undermount Basins (needs a width of at least 1200 mm; usually 2 taps)");
  });

  it("leaves out prices and codes", () => {
    expect(text).not.toMatch(/£|price|PC-|ST-|BA-|TP-|WS-|PT-/i);
  });
});

describe("buildExtractionRequest", () => {
  const request = buildExtractionRequest(sampleConversation("emma"), "claude-opus-5-5");

  it("uses the model it's given, adaptive thinking and high effort", () => {
    expect(request).toMatchObject({
      model: "claude-opus-5-5",
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
    });
  });

  it("offers one strict tool and lets Claude call it (forced tool use isn't available)", () => {
    expect(request.tools).toHaveLength(1);
    expect(request.tools?.[0]).toMatchObject({ name: TOOL_NAME, strict: true });
    expect(request.tool_choice).toEqual({ type: "auto", disable_parallel_tool_use: true });
  });

  it("has no fallback model", () => {
    expect(request).not.toHaveProperty("fallbacks");
    expect(request).not.toHaveProperty("betas");
  });

  it("puts the rules and catalogue in the system prompt and the conversation in the message", () => {
    expect(request.system).toContain("Copy each quote exactly from a single message");
    expect(request.system).toContain("<catalogue>");
    expect(request.messages).toHaveLength(1);
    expect(request.messages[0].content).toContain('<message id="m3"');
  });
});
