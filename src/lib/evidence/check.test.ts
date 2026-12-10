import { describe, expect, it } from "vitest";
import { sampleConversation } from "@/test/samples";
import { checkEvidence, checkQuote, quoteAppearsIn } from "./check";

const emma = sampleConversation("emma").messages;
const daniel = sampleConversation("daniel").messages;
const raj = sampleConversation("raj").messages;

describe("quoteAppearsIn", () => {
  const text = "We'd like it painted in Heron Grey with the Carrara Marble top.";

  it("passes an exact quote", () => {
    expect(quoteAppearsIn("painted in Heron Grey", text)).toBe(true);
  });

  it("passes a quote with different spacing and case", () => {
    expect(quoteAppearsIn("PAINTED  in\nheron grey", text)).toBe(true);
  });

  it("passes curly vs straight apostrophes", () => {
    expect(quoteAppearsIn("We’d like it", text)).toBe(true);
  });

  it("fails a slight paraphrase", () => {
    expect(quoteAppearsIn("painted Heron Grey", text)).toBe(false);
    expect(quoteAppearsIn("We would like it painted in Heron Grey", text)).toBe(false);
    expect(quoteAppearsIn("painted in Heron Gray", text)).toBe(false);
  });

  it("fails an empty quote", () => {
    expect(quoteAppearsIn("   ", text)).toBe(false);
  });
});

describe("checkQuote", () => {
  it("passes Daniel's quote written with a hyphen instead of the en dash", () => {
    const result = checkQuote(
      { quote: "Brushed brass sounds good for the taps - wall-mounted please", messageId: "m5" },
      daniel,
    );
    expect(result).toEqual({
      quote: "Brushed brass sounds good for the taps - wall-mounted please",
      messageId: "m5",
      ok: true,
      sender: "customer",
      timestamp: "2026-11-26T19:22",
    });
  });

  it("fails a quote linked to the wrong message, and says where it actually is", () => {
    const result = checkQuote({ quote: "painted in Heron Grey", messageId: "m1" }, emma);
    expect(result.ok).toBe(false);
    expect(result.problem).toMatch(/isn't in the message it was linked to/);
    expect(result.problem).toMatch(/2026-11-17T20:05/);
  });

  it("fails a message id that doesn't exist", () => {
    expect(checkQuote({ quote: "Heron Grey", messageId: "m99" }, emma)).toMatchObject({
      ok: false,
      sender: null,
      problem: expect.stringMatching(/doesn't exist/),
    });
  });

  it("fails a quote that isn't anywhere in the conversation", () => {
    expect(checkQuote({ quote: "Forest Green please", messageId: "m5" }, raj).problem).toMatch(
      /doesn't appear word for word/,
    );
  });

  it("takes the sender from the real message, not from the model", () => {
    // m4 is the Hollins & Marsh Instagram reply.
    const result = checkQuote({ quote: "our Brushed Brass finish is very close", messageId: "m4" }, daniel);
    expect(result).toMatchObject({ ok: true, sender: "staff", timestamp: "2026-11-26T09:30" });
  });
});

describe("checkEvidence", () => {
  it("passes when every quote passes and one is from the customer", () => {
    const result = checkEvidence(
      [
        { quote: "our Brushed Brass finish is very close", messageId: "m4" },
        { quote: "Brushed brass sounds good for the taps – wall-mounted please.", messageId: "m5" },
      ],
      daniel,
    );
    expect(result.ok).toBe(true);
    expect(result.customerQuotes).toEqual(["Brushed brass sounds good for the taps – wall-mounted please."]);
  });

  it("fails when only a staff message backs it up", () => {
    const result = checkEvidence([{ quote: "our Brushed Brass finish is very close", messageId: "m4" }], daniel);
    expect(result.ok).toBe(false);
    expect(result.problems).toEqual([
      "Only Hollins & Marsh messages mention this; the customer hasn't said it in their own words.",
    ]);
  });

  it("fails if any one quote fails, even when another passes", () => {
    const result = checkEvidence(
      [
        { quote: "Brushed brass sounds good for the taps", messageId: "m5" },
        { quote: "brass taps are perfect", messageId: "m5" },
      ],
      daniel,
    );
    expect(result.ok).toBe(false);
    expect(result.problems).toHaveLength(1);
  });

  it("fails when there are no quotes at all", () => {
    expect(checkEvidence([], emma)).toMatchObject({ ok: false, customerQuotes: [] });
  });

  it("fails an empty quote", () => {
    expect(checkEvidence([{ quote: "", messageId: "m3" }], emma).ok).toBe(false);
  });
});
