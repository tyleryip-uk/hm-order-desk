import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { summariseOrder } from "@/lib/spec/summary";
import { emmaProposal, sophieProposal } from "@/test/proposals";
import { fakeReply, toolCall, toToolInput } from "@/test/replies";
import { sampleConversation } from "@/test/samples";
import { describeApiError, extractionFromReply, NEEDS_REVIEW, readExtractionReply } from "./read-response";

const emma = sampleConversation("emma");
const emmaInput = toToolInput(emmaProposal);

describe("readExtractionReply: failures stop with a clear message", () => {
  it("a refusal", () => {
    const result = readExtractionReply(fakeReply(emmaInput, { stop_reason: "refusal", content: [] }));
    expect(result).toEqual({
      ok: false,
      error: `Claude declined to read this conversation. ${NEEDS_REVIEW}`,
      model: "claude-opus-5-5",
    });
  });

  it("a reply cut off at the token limit, even if it contains a tool call", () => {
    const result = readExtractionReply(fakeReply(emmaInput, { stop_reason: "max_tokens" }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain("cut off");
  });

  it("no tool call (Claude answered in text)", () => {
    const content = [{ type: "text", text: "Here is the spec…", citations: null }] as Anthropic.ContentBlock[];
    const result = readExtractionReply(fakeReply(emmaInput, { stop_reason: "end_turn", content }));
    expect(!result.ok && result.error).toBe(`Claude didn't return an order spec. ${NEEDS_REVIEW}`);
  });

  it("a call to some other tool", () => {
    const result = readExtractionReply(fakeReply(emmaInput, { content: [toolCall(emmaInput, "something_else")] }));
    expect(!result.ok && result.error).toContain("didn't return an order spec");
  });

  it("two order specs", () => {
    const result = readExtractionReply(fakeReply(emmaInput, { content: [toolCall(emmaInput), toolCall(emmaInput)] }));
    expect(!result.ok && result.error).toContain("more than one order spec");
  });

  it("an answer that doesn't fit the schema, naming the problem", () => {
    const result = readExtractionReply(fakeReply({ ...emmaInput, notes: "none" }));
    expect(!result.ok && result.error).toBe(
      `Claude's answer isn't in the expected form: notes: Invalid input: expected array, received string. ${NEEDS_REVIEW}`,
    );
  });
});

describe("extractionFromReply", () => {
  it("records the model that answered and runs every check (Emma: ready to quote)", () => {
    const result = extractionFromReply(fakeReply(emmaInput, { model: "claude-opus-5-5-test" }), emma);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.model).toBe("claude-opus-5-5-test");
    expect(summariseOrder(result.spec).text).toBe("Ready to quote");
  });

  it("an invented quote makes the field unverified, never confirmed", () => {
    const input = toToolInput(emmaProposal);
    input.product.paintColour.evidence = [{ quote: "We'd love it in Heron Grey please", messageId: "m3" }];
    const result = extractionFromReply(fakeReply(input), emma);
    expect(result.ok && result.spec.product.paintColour.status).toBe("unverified");
  });

  it("a quote pinned on the wrong message is unverified", () => {
    const input = toToolInput(emmaProposal);
    input.product.stoneTop.evidence = [{ quote: "with the Carrara Marble top", messageId: "m1" }];
    const result = extractionFromReply(fakeReply(input), emma);
    expect(result.ok && result.spec.product.stoneTop.status).toBe("unverified");
  });

  it("Sophie's taps come through with a quantity of 2", () => {
    const result = extractionFromReply(fakeReply(toToolInput(sophieProposal)), sampleConversation("sophie"));
    expect(result.ok && result.spec.product.taps).toMatchObject({ quantity: 2, status: "confirmed" });
  });
});

describe("describeApiError", () => {
  const headers = new Headers({ "x-api-key": "sk-ant-secret" });

  it("explains each kind of failure in plain English and keeps the order in review", () => {
    const cases: [unknown, string][] = [
      [new Anthropic.AuthenticationError(401, { message: "bad key sk-ant-secret" }, "bad key sk-ant-secret", headers), "couldn't sign in"],
      [new Anthropic.RateLimitError(429, undefined, "slow down", headers), "too many requests"],
      [new Anthropic.InternalServerError(529, undefined, "overloaded", headers), "error 529"],
      [new Anthropic.APIConnectionError({ message: "ECONNRESET" }), "couldn't reach Claude"],
      [new Anthropic.APIConnectionTimeoutError(), "too long"],
      [new Anthropic.BadRequestError(400, undefined, "bad", headers), "error 400"],
      [new Anthropic.CredentialsError("no key"), "API key is missing"],
      [new Error("boom"), "Something went wrong"],
    ];
    for (const [error, expected] of cases) {
      const message = describeApiError(error);
      expect(message).toContain(expected);
      expect(message.endsWith(NEEDS_REVIEW)).toBe(true);
      expect(message).not.toContain("sk-ant");
    }
  });
});
