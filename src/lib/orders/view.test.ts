import { describe, expect, it } from "vitest";
import { sampleOrder } from "@/test/orders";
import { buildOrder } from "./order";
import { NOTE_LABELS, NOT_GIVEN, orderPageView } from "./view";

const row = (view: ReturnType<typeof orderPageView>, key: string) =>
  [...view.product, ...view.details].find((r) => r.key === key)!;

describe("orderPageView: Sophie", () => {
  const view = orderPageView(sampleOrder("sophie"));

  it("shows the latest width with the earlier one, and status in words", () => {
    expect(row(view, "widthMm")).toMatchObject({
      label: "Width (mm)",
      valueText: "1300 mm",
      status: "conflict",
      statusLabel: "Needs staff check",
      earlier: ["1100 mm (Wed 11 Nov 2026, 14:22)"],
    });
  });

  it("shows taps with the quantity", () => {
    expect(row(view, "taps")).toMatchObject({ valueText: "Deck Mixer, Brushed Brass × 2", statusLabel: "Confirmed" });
  });

  it("highlights the current and the earlier quote in the right messages", () => {
    const width = row(view, "widthMm");
    const m1 = view.messages.find((m) => m.id === "m1")!;
    const m3 = view.messages.find((m) => m.id === "m3")!;
    const [earlier] = width.highlights.m1;
    const [current] = width.highlights.m3;
    expect(earlier.kind).toBe("earlier");
    expect(m1.text.slice(earlier.start, earlier.end)).toBe(width.quotes.find((q) => q.kind === "earlier")!.quote);
    expect(current.kind).toBe("current");
    expect(m3.text.slice(current.start, current.end).toLowerCase()).toContain("1300mm");
  });

  it("gives each quote's sender and time", () => {
    const earlier = row(view, "widthMm").quotes.find((q) => q.kind === "earlier")!;
    expect(earlier).toMatchObject({ senderLabel: "Sophie Turner", senderIsCustomer: true, timeLabel: "Wed 11 Nov 2026, 14:22", earlierValue: "1100 mm", found: true });
  });

  it("shows verified notes and what goes in the sheet's Notes column", () => {
    expect(view.notes.map((n) => ({ label: n.label, statusLabel: n.statusLabel }))).toEqual([
      { label: "Wall measures 1320mm", statusLabel: NOTE_LABELS.verified },
    ]);
    expect(view.sheetNotes).toBe("Taps x2; Wall measures 1320mm");
  });

  it("labels messages by sender, with the customer's name", () => {
    expect(view.messages.map((m) => m.senderLabel)).toEqual(["Sophie Turner", "Hollins & Marsh", "Sophie Turner"]);
  });
});

describe("orderPageView: Raj and Daniel", () => {
  it("an undecided field says so in words and lists the possible options", () => {
    const view = orderPageView(sampleOrder("raj"));
    expect(row(view, "paintColour")).toMatchObject({ valueText: NOT_GIVEN, statusLabel: "Needs staff check", candidates: ["Lichen Green", "Forest Green"] });
    expect(row(view, "taps")).toMatchObject({ valueText: NOT_GIVEN, statusLabel: "Waiting on customer", quotes: [] });
  });

  it("order details are listed after the vanity unit", () => {
    const view = orderPageView(sampleOrder("daniel"));
    expect(view.details.map((r) => [r.label, r.valueText])).toEqual([
      ["Partner", "Hart Interiors"],
      ["Delivery town", "Leeds"],
      ["Delivery week", "the week of 18 January"],
    ]);
    expect(view.model).toBe("claude-opus-5-5");
  });
});

describe("unverified notes and failed quotes", () => {
  it("an unverified note is labelled as a suggestion; its missing quote isn't highlighted", () => {
    const order = sampleOrder("emma");
    if (!order.result.ok) throw new Error("expected a result");
    order.result.spec.details.notes.push({
      text: "Customer wants soft-close drawers",
      status: "unverified",
      evidence: [{ quote: "soft-close drawers please", messageId: "m3", verified: false, timestamp: "2026-11-17T20:05", sender: "customer", problem: "not found" }],
      problems: ["not found"],
      approval: null,
    });
    const note = orderPageView(order).notes.at(-1)!;
    expect(note).toMatchObject({ verified: false, statusLabel: NOTE_LABELS.unverified, highlights: {} });
    expect(note.quotes[0]).toMatchObject({ found: false, problem: "not found" });
    expect(note.announcement).toBe("Customer wants soft-close drawers: No quotes could be highlighted; 1 not found in the conversation.");
  });
});

describe("selectionAnnouncement", () => {
  it("says how many quotes are highlighted and who sent them", () => {
    const view = orderPageView(sampleOrder("sophie"));
    expect(row(view, "widthMm").announcement).toBe(
      "Width (mm): 2 quotes highlighted, from Sophie Turner (Sat 14 Nov 2026, 16:48) and Sophie Turner (Wed 11 Nov 2026, 14:22).",
    );
    expect(row(orderPageView(sampleOrder("raj")), "taps").announcement).toBe("Taps: no quotes from the conversation.");
  });
});

describe("an order Claude's answer couldn't be used for", () => {
  it("shows the reason and the conversation, with no field table", () => {
    const view = orderPageView(buildOrder("x", "Channel: WhatsApp\nCustomer: Test Person (fictional)\n---\n[01/12/2026, 10:00] Test Person: hello", null));
    expect(view.error).toContain("couldn't be read");
    expect(view.product).toEqual([]);
    expect(view.messages).toHaveLength(1);
  });
});
