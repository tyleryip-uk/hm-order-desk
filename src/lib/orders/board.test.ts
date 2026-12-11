import { describe, expect, it } from "vitest";
import { sampleOrder, sampleOrders } from "@/test/orders";
import { boardCard, sortBoard, unverifiedNotesLabel, type BoardCard } from "./board";
import { buildOrder } from "./order";

describe("boardCard (recorded replies)", () => {
  it("shows each sample order's customer, channel and summary", () => {
    const cards = sampleOrders().map(boardCard);
    expect(cards.map(({ id, customer, channel, group, summary, unverifiedNotes }) => ({ id, customer, channel, group, summary, unverifiedNotes }))).toEqual([
      { id: "emma-clarke", customer: "Emma Clarke", channel: "Email", group: "ready-to-quote", summary: "Ready to quote", unverifiedNotes: 0 },
      {
        id: "raj-patel",
        customer: "Raj Patel",
        channel: "WhatsApp",
        group: "needs-staff-check",
        summary: "Waiting on customer: taps, waste · Needs staff check: paint colour",
        unverifiedNotes: 0,
      },
      {
        id: "sophie-turner",
        customer: "Sophie Turner",
        channel: "Email",
        group: "needs-staff-check",
        summary: "Needs staff check: width, stone top",
        unverifiedNotes: 0,
      },
      {
        id: "daniel-okafor",
        customer: "Daniel Okafor",
        channel: "Instagram",
        group: "needs-staff-check",
        summary: "Waiting on customer: waste · Needs staff check: taps",
        unverifiedNotes: 0,
      },
    ]);
  });

  it("shows when the customer last wrote", () => {
    expect(boardCard(sampleOrder("raj"))).toMatchObject({
      lastCustomerMessageAt: "2026-11-22T10:20:55",
      lastCustomerMessageLabel: "Sun 22 Nov 2026, 10:20",
    });
  });

  it("counts unverified note suggestions so they're never hidden", () => {
    const order = sampleOrder("emma");
    if (!order.result.ok) throw new Error("expected a result");
    const invented = { text: "Customer wants soft-close drawers", status: "unverified" as const, evidence: [], problems: [], approval: null };
    order.result.spec.details.notes.push(invented, { ...invented, text: "Second" });
    expect(boardCard(order)).toMatchObject({ unverifiedNotes: 2, summary: "Ready to quote" });
    expect(unverifiedNotesLabel(1)).toBe("1 unverified note suggestion");
    expect(unverifiedNotesLabel(2)).toBe("2 unverified note suggestions");
  });

  it("an approved note suggestion no longer counts", () => {
    const order = sampleOrder("emma");
    if (!order.result.ok) throw new Error("expected a result");
    order.result.spec.details.notes.push({
      text: "Customer wants soft-close drawers",
      status: "unverified",
      evidence: [],
      problems: [],
      approval: { field: "note", value: "Customer wants soft-close drawers", approvedBy: "Priya", approvedAt: "2026-12-11T10:00:00Z" },
    });
    expect(boardCard(order).unverifiedNotes).toBe(0);
  });

  it("an order whose saved answer can't be read needs a staff check", () => {
    const card = boardCard(buildOrder("broken", "Channel: WhatsApp\nCustomer: Test Person (fictional)\n---\n[01/12/2026, 10:00] Test Person: hello", "not json"));
    expect(card).toMatchObject({ group: "needs-staff-check", summary: "Needs review: Claude's answer couldn't be used" });
  });
});

describe("sortBoard: action needed first, then newest customer message", () => {
  const card = (id: string, group: BoardCard["group"], at: string | null): BoardCard => ({
    id,
    customer: id,
    channel: "Email",
    group,
    groupLabel: "",
    summary: "",
    unverifiedNotes: 0,
    lastCustomerMessageAt: at,
    lastCustomerMessageLabel: "",
  });

  it("puts Needs staff check first, then Waiting on customer, then Ready to quote", () => {
    const sorted = sortBoard([
      card("ready", "ready-to-quote", "2026-12-01T10:00"),
      card("waiting", "waiting-on-customer", "2026-11-01T10:00"),
      card("check", "needs-staff-check", "2026-10-01T10:00"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["check", "waiting", "ready"]);
  });

  it("within a group, newest customer message first; no messages last", () => {
    const sorted = sortBoard([
      card("older", "needs-staff-check", "2026-11-14T16:48"),
      card("none", "needs-staff-check", null),
      card("newest", "needs-staff-check", "2026-11-26T19:22"),
      card("middle", "needs-staff-check", "2026-11-22T10:20:55"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["newest", "middle", "older", "none"]);
  });

  it("doesn't change the list it's given", () => {
    const cards = [card("b", "ready-to-quote", null), card("a", "needs-staff-check", null)];
    sortBoard(cards);
    expect(cards.map((c) => c.id)).toEqual(["b", "a"]);
  });

  it("the sample board: Daniel, Raj, Sophie (staff checks, newest first), then Emma", () => {
    expect(sortBoard(sampleOrders().map(boardCard)).map((c) => c.customer)).toEqual([
      "Daniel Okafor",
      "Raj Patel",
      "Sophie Turner",
      "Emma Clarke",
    ]);
  });
});
