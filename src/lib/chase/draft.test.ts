import { describe, expect, it } from "vitest";
import type { Conversation, Message } from "@/lib/conversation/types";
import { sampleOrder } from "@/test/orders";
import { sampleConversation } from "@/test/samples";
import {
  andList,
  defaultDraftChannel,
  draftChaseMessage,
  emailSubject,
  firstName,
  matchingWasteText,
  ORDERS_EMAIL,
  questionText,
  type DraftChannel,
} from "./draft";
import { chaseQuestions, type ChaseQuestion } from "./questions";

const conversation = (customer: string | null, messages: Partial<Message>[] = []): Conversation => ({
  customer,
  channel: null,
  messages: messages.map((m, i) => ({
    id: `m${i + 1}`,
    sender: "customer",
    senderName: customer ?? "someone",
    timestamp: "2026-11-20T10:00",
    channel: "Email",
    text: "",
    ...m,
  })),
});

const WASTE: ChaseQuestion = { kind: "missing", fields: ["waste"], options: ["Slotted Waste, Chrome"] };
const PAINT: ChaseQuestion = { kind: "choose", fields: ["paintColour"], options: ["Lichen Green", "Forest Green"] };
const TAPS: ChaseQuestion = { kind: "missing", fields: ["taps"], options: ["Deck Mixer, Chrome"] };

describe("questionText", () => {
  it.each<[ChaseQuestion, string]>([
    [WASTE, "Which waste would you like?"],
    [{ kind: "missing", fields: ["widthMm", "heightMm", "depthMm"], options: [] }, "What width, height and depth would you like, in mm?"],
    [PAINT, "For the paint colour, did you mean Lichen Green or Forest Green?"],
    [{ kind: "choose", fields: ["widthMm"], options: ["1250 mm", "1300 mm"] }, "For the width, did you mean 1250 mm or 1300 mm?"],
    [{ kind: "confirm", fields: ["taps"], options: [] }, "Could you confirm which taps you'd like?"],
    [{ kind: "confirm", fields: ["depthMm"], options: [] }, "Could you confirm the depth you'd like, in mm?"],
  ])("%j → %s", (q, text) => {
    expect(questionText(q)).toBe(text);
  });
});

describe("matchingWasteText", () => {
  it("one matching waste", () => {
    const q: ChaseQuestion = { ...WASTE, matchesTaps: { finish: "Brushed Brass", wastes: ["Click-clack Waste, Brushed Brass"] } };
    expect(matchingWasteText(q)).toBe("To match your Brushed Brass taps, the matching option is the Click-clack Waste, Brushed Brass.");
  });

  it("two matching wastes", () => {
    const q: ChaseQuestion = { ...WASTE, matchesTaps: { finish: "Chrome", wastes: ["Click-clack Waste, Chrome", "Slotted Waste, Chrome"] } };
    expect(matchingWasteText(q)).toBe(
      "To match your Chrome taps, the matching options are the Click-clack Waste, Chrome or the Slotted Waste, Chrome.",
    );
  });

  it("none", () => {
    expect(matchingWasteText(WASTE)).toBeNull();
  });

  it("makes no claims beyond catalogue facts", () => {
    const q: ChaseQuestion = { ...WASTE, matchesTaps: { finish: "Chrome", wastes: ["Slotted Waste, Chrome"] } };
    expect(matchingWasteText(q)).not.toMatch(/most|popular|recommend|usually|customers/i);
  });
});

describe("helpers", () => {
  it("firstName", () => {
    expect(firstName("Raj Patel")).toBe("Raj");
    expect(firstName("Raj Patel (fictional)")).toBe("Raj");
    expect(firstName("  ")).toBeNull();
    expect(firstName(null)).toBeNull();
  });

  it("andList", () => {
    expect(andList(["taps"])).toBe("taps");
    expect(andList(["paint colour", "taps", "waste"])).toBe("paint colour, taps and waste");
  });

  it("defaultDraftChannel uses the channel the customer last wrote on; Phone or none → Email", () => {
    expect(defaultDraftChannel(sampleConversation("raj"))).toBe("WhatsApp");
    expect(defaultDraftChannel(sampleConversation("daniel"))).toBe("Email");
    expect(defaultDraftChannel(conversation("A", [{ channel: "Instagram" }]))).toBe("Instagram");
    expect(defaultDraftChannel(conversation("A", [{ channel: "Phone" }]))).toBe("Email");
    expect(defaultDraftChannel(conversation("A"))).toBe("Email");
  });

  it("emailSubject replies to the latest email subject, without doubling Re:", () => {
    expect(emailSubject(conversation("A", [{ subject: "Double vanity" }, { subject: "Re: RE: Double vanity", sender: "staff" }]))).toBe(
      "Re: Double vanity",
    );
    expect(emailSubject(conversation("A"))).toBe("A few questions about your vanity unit");
  });
});

describe("draftChaseMessage", () => {
  const raj = conversation("Raj Patel");

  it("WhatsApp: short, one line per question, no sign-off", () => {
    expect(draftChaseMessage([PAINT, TAPS], "WhatsApp", raj)).toEqual({
      subject: null,
      body:
        "Hi Raj! Thanks for your messages. Just a few things before we can quote:\n\n" +
        "- For the paint colour, did you mean Lichen Green or Forest Green?\n" +
        "- Which taps would you like?\n\n" +
        "Thanks!",
    });
  });

  it("WhatsApp: one question reads as one thing", () => {
    expect(draftChaseMessage([WASTE], "WhatsApp", raj).body).toBe(
      "Hi Raj! Thanks for your messages. Just one thing before we can quote:\n\nWhich waste would you like?\n\nThanks!",
    );
  });

  it("Email: numbered questions, our options listed (not for a choice), greeting and sign-off", () => {
    const { subject, body } = draftChaseMessage([PAINT, TAPS], "Email", raj);
    expect(subject).toBe("A few questions about your vanity unit");
    expect(body).toBe(
      "Hi Raj,\n\n" +
        "Thank you for your message. Before we can prepare your quote, we just need a few more details from you:\n\n" +
        "1. For the paint colour, did you mean Lichen Green or Forest Green?\n\n" +
        "2. Which taps would you like? Our options are:\n   - Deck Mixer, Chrome\n\n" +
        "Once we have these, we'll send your quote.\n\n" +
        "Best wishes,\nHollins & Marsh",
    );
  });

  it("Email: one question isn't numbered", () => {
    const { body } = draftChaseMessage([WASTE], "Email", raj);
    expect(body).toContain("we just need one more thing from you:\n\nWhich waste would you like? Our options are:\n   - Slotted Waste, Chrome\n\n");
    expect(body).toContain("Once we have this, we'll send your quote.");
    expect(body).not.toContain("1.");
  });

  it("Instagram: short, says what's needed and points to email", () => {
    expect(draftChaseMessage([PAINT, TAPS, WASTE], "Instagram", raj)).toEqual({
      subject: null,
      body:
        "Hi Raj! Thanks for your message. Before we can quote, we just need to check your paint colour, taps and waste. " +
        `Could you email the details to ${ORDERS_EMAIL}? We'll pick it up from there. Thanks!`,
    });
  });

  it.each<DraftChannel>(["WhatsApp", "Email", "Instagram"])("%s: says 'Hi there' when there's no name", (channel) => {
    expect(draftChaseMessage([WASTE], channel, conversation(null)).body).toMatch(/^Hi there[,!]/);
  });
});

describe("draftChaseMessage: sample orders", () => {
  const draftFor = (name: "raj" | "daniel", channel: DraftChannel) => {
    const order = sampleOrder(name);
    if (!order.result.ok) throw new Error("sample should load");
    return draftChaseMessage(chaseQuestions(order.result.spec), channel, order.conversation);
  };

  it("Raj on WhatsApp", () => {
    expect(draftFor("raj", "WhatsApp").body).toBe(
      "Hi Raj! Thanks for your messages. Just a few things before we can quote:\n\n" +
        "- For the paint colour, did you mean Lichen Green or Forest Green?\n" +
        "- Which taps would you like?\n" +
        "- Which waste would you like?\n\n" +
        "Thanks!",
    );
  });

  it("Daniel by email, replying to his subject, with the waste options", () => {
    const draft = draftFor("daniel", "Email");
    expect(draft.subject).toBe("Re: Vanity – from Instagram (Hart Interiors referral)");
    expect(draft.body).toBe(
      "Hi Daniel,\n\n" +
        "Thank you for your message. Before we can prepare your quote, we just need one more thing from you:\n\n" +
        "Which waste would you like? To match your Brushed Brass taps, the matching option is the Click-clack Waste, Brushed Brass. Our options are:\n" +
        "   - Click-clack Waste, Chrome\n" +
        "   - Click-clack Waste, Brushed Brass\n" +
        "   - Click-clack Waste, Matt Black\n" +
        "   - Slotted Waste, Chrome\n\n" +
        "Once we have this, we'll send your quote.\n\n" +
        "Best wishes,\nHollins & Marsh",
    );
  });

  it("Daniel on WhatsApp also names the matching waste; Instagram stays short", () => {
    expect(draftFor("daniel", "WhatsApp").body).toBe(
      "Hi Daniel! Thanks for your messages. Just one thing before we can quote:\n\n" +
        "Which waste would you like? To match your Brushed Brass taps, the matching option is the Click-clack Waste, Brushed Brass.\n\n" +
        "Thanks!",
    );
    expect(draftFor("daniel", "Instagram").body).not.toContain("To match");
  });

  it("Raj (no taps yet) gets no matching waste line", () => {
    for (const channel of ["WhatsApp", "Email", "Instagram"] as const) {
      expect(draftFor("raj", channel).body).not.toContain("To match");
    }
  });

  it("never repeats Daniel's 'gold taps' (his changed taps are for staff, not the customer)", () => {
    for (const channel of ["WhatsApp", "Email", "Instagram"] as const) {
      expect(draftFor("daniel", channel).body.toLowerCase()).not.toContain("gold");
    }
  });
});
