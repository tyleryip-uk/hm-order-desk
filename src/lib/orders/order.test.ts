import { describe, expect, it } from "vitest";
import { NEEDS_REVIEW } from "@/lib/extract/read-response";
import { buildOrder, lastCustomerMessageAt } from "./order";

const CONVERSATION = "Channel: WhatsApp\nCustomer: Test Person (fictional)\n---\n[01/12/2026, 10:00] Test Person: hello\n[01/12/2026, 10:05] Hollins & Marsh: hi";

describe("buildOrder: broken files give a clear message, never a crash", () => {
  it("a saved answer that isn't valid JSON", () => {
    const order = buildOrder("x", CONVERSATION, "{not json");
    expect(order.result).toEqual({ ok: false, error: `Claude's saved answer for this order couldn't be read. ${NEEDS_REVIEW}`, model: null });
    expect(order.conversation.messages).toHaveLength(2);
  });

  it("a saved answer that's JSON but not a Claude reply", () => {
    expect(buildOrder("x", CONVERSATION, '{"hello": 1}').result.ok).toBe(false);
  });

  it("a missing answer or conversation", () => {
    expect(buildOrder("x", CONVERSATION, null).result.ok).toBe(false);
    const noConversation = buildOrder("x", null, null);
    expect(noConversation.result).toMatchObject({ ok: false, error: expect.stringContaining("conversation for this order couldn't be read") });
  });

  it("a saved refusal stays in Needs review, with the model", () => {
    const refusal = JSON.stringify({ model: "claude-opus-5-5", stop_reason: "refusal", content: [] });
    expect(buildOrder("x", CONVERSATION, refusal).result).toMatchObject({ ok: false, model: "claude-opus-5-5" });
  });
});

describe("lastCustomerMessageAt", () => {
  it("is the latest customer message, ignoring staff replies", () => {
    expect(lastCustomerMessageAt(buildOrder("x", CONVERSATION, null).conversation)).toBe("2026-12-01T10:00");
  });
});
