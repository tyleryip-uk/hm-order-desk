import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ConversationParseError,
  channelFromText,
  parseConversation,
  parseEmailDate,
  senderType,
} from "./parse";

function sample(name: string) {
  return readFileSync(join(process.cwd(), "data/conversations", name), "utf8");
}

describe("parseConversation on the sample conversations", () => {
  it("Emma: three emails, customer and staff, header read", () => {
    const c = parseConversation(sample("01_emma-clarke_email.txt"));
    expect(c.customer).toBe("Emma Clarke");
    expect(c.channel).toBe("Email");
    expect(c.messages.map((m) => [m.id, m.sender, m.timestamp])).toEqual([
      ["m1", "customer", "2026-11-16T09:12"],
      ["m2", "staff", "2026-11-16T11:40"],
      ["m3", "customer", "2026-11-17T20:05"],
    ]);
    expect(c.messages[2].text).toContain("Taps: Wall-mounted Mixer, Chrome – our plumber");
    expect(c.messages[2].text.startsWith("Perfect, 550mm high")).toBe(true);
    expect(c.messages[0].subject).toBe("Vanity unit for our main bathroom");
  });

  it("Raj: twelve WhatsApp messages with seconds in the timestamp", () => {
    const c = parseConversation(sample("02_raj-patel_whatsapp.txt"));
    expect(c.customer).toBe("Raj Patel");
    expect(c.channel).toBe("WhatsApp");
    expect(c.messages).toHaveLength(12);
    expect(c.messages[3]).toMatchObject({
      id: "m4",
      sender: "customer",
      senderName: "Raj Patel",
      timestamp: "2026-11-18T12:31:09",
      channel: "WhatsApp",
      text: "width is 700mm, we measured twice lol",
    });
    expect(c.messages[2].sender).toBe("staff");
  });

  it("Sophie: three emails", () => {
    const c = parseConversation(sample("03_sophie-turner_email.txt"));
    expect(c.messages.map((m) => m.sender)).toEqual(["customer", "staff", "customer"]);
    expect(c.messages[2].text).toContain("let's make it 1300mm wide");
  });

  it("Daniel: Instagram DMs then an email, first channel is Instagram", () => {
    const c = parseConversation(sample("04_daniel-okafor_instagram-and-email.txt"));
    expect(c.customer).toBe("Daniel Okafor");
    expect(c.channel).toBe("Instagram");
    expect(c.messages.map((m) => [m.channel, m.sender, m.timestamp])).toEqual([
      ["Instagram", "customer", "2026-11-25T21:14"],
      ["Instagram", "customer", "2026-11-25T21:14"],
      ["Instagram", "customer", "2026-11-25T21:15"],
      ["Instagram", "staff", "2026-11-26T09:30"],
      ["Email", "customer", "2026-11-26T19:22"],
    ]);
    expect(c.messages[4].text).toContain("Brushed brass sounds good for the taps – wall-mounted please.");
  });

  it("never turns the 'Expected outcome' header line into a message", () => {
    for (const file of [
      "01_emma-clarke_email.txt",
      "02_raj-patel_whatsapp.txt",
      "03_sophie-turner_email.txt",
      "04_daniel-okafor_instagram-and-email.txt",
    ]) {
      const c = parseConversation(sample(file));
      expect(c.messages.some((m) => m.text.includes("Expected outcome"))).toBe(false);
    }
  });
});

describe("parseConversation edge cases", () => {
  it("joins a chat message that runs over several lines", () => {
    const c = parseConversation(
      "Channel: WhatsApp\n---\n[01/12/2026, 10:00:00] Ann: first line\nsecond line\n[01/12/2026, 10:01:00] Hollins & Marsh: thanks",
    );
    expect(c.messages[0].text).toBe("first line\nsecond line");
    expect(c.messages[1].sender).toBe("staff");
  });

  it("explains when a chat has no channel", () => {
    expect(() => parseConversation("[01/12/2026 10:00] ann: hello")).toThrow(ConversationParseError);
  });

  it("explains when nothing can be read", () => {
    expect(() => parseConversation("   \n\n")).toThrow(/No messages found/);
  });

  it("explains an email without a date", () => {
    expect(() => parseConversation("From: Ann <ann@example.com>\n\nHello")).toThrow(/Date/);
  });
});

describe("helpers", () => {
  it("senderType recognises Hollins & Marsh by name, handle or email", () => {
    expect(senderType("Hollins & Marsh <orders@hollinsmarsh.example>")).toBe("staff");
    expect(senderType("hollinsmarsh")).toBe("staff");
    expect(senderType("daniel.okafor.home")).toBe("customer");
  });

  it("channelFromText picks the first channel mentioned", () => {
    expect(channelFromText("Instagram DM, then email")).toBe("Instagram");
    expect(channelFromText("WhatsApp (chat export)")).toBe("WhatsApp");
    expect(channelFromText("carrier pigeon")).toBeNull();
  });

  it("parseEmailDate reads the email date format", () => {
    expect(parseEmailDate("Sat, 14 Nov 2026 16:48")).toBe("2026-11-14T16:48");
    expect(parseEmailDate("yesterday")).toBeNull();
  });
});
