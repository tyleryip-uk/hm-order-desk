import { describe, expect, it } from "vitest";
import { formatMessageTime, formatValue, senderLabel, STATUS_LABELS } from "./labels";

describe("labels", () => {
  it("writes every status in words", () => {
    expect(STATUS_LABELS).toEqual({
      confirmed: "Confirmed",
      missing: "Waiting on customer",
      conflict: "Needs staff check",
      unverified: "Can't verify: quote not found",
    });
  });

  it("formats sizes in mm and taps with a quantity", () => {
    expect(formatValue("widthMm", 1300)).toBe("1300 mm");
    expect(formatValue("paintColour", "Heron Grey")).toBe("Heron Grey");
    expect(formatValue("taps", "Deck Mixer, Brushed Brass", 2)).toBe("Deck Mixer, Brushed Brass × 2");
    expect(formatValue("taps", "Deck Mixer, Brushed Brass", 1)).toBe("Deck Mixer, Brushed Brass");
  });

  it("formats message times with the weekday", () => {
    expect(formatMessageTime("2026-11-16T09:12")).toBe("Mon 16 Nov 2026, 09:12");
    expect(formatMessageTime("2026-11-18T12:31:09")).toBe("Wed 18 Nov 2026, 12:31");
    expect(formatMessageTime(null)).toBe("unknown time");
  });

  it("names senders the way staff know them", () => {
    expect(senderLabel({ sender: "customer", senderName: "Emma Clarke <emma.clarke@example.com>" })).toBe("Emma Clarke");
    expect(senderLabel({ sender: "customer", senderName: "daniel.okafor.home" })).toBe("daniel.okafor.home");
    expect(senderLabel({ sender: "staff", senderName: "hollinsmarsh" })).toBe("Hollins & Marsh");
  });
});
