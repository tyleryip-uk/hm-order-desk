import { describe, expect, it } from "vitest";
import { activeApprovals, type ApprovalEntry, type LogEntry } from "@/lib/approvals/log";
import { sampleOrder } from "@/test/orders";
import { buildOrder } from "./order";
import { approvalHistory, HISTORY_STATES, NOTE_LABELS, NOT_GIVEN, NOTHING_TO_ASK, orderPageView, savedAnnouncement, SHEET_NOT_READY } from "./view";
import { orList } from "@/lib/spec/labels";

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

describe("approval controls and history", () => {
  const at = (minute: number) => `2026-12-11T14:${String(minute).padStart(2, "0")}:00.000Z`;
  const approval = (id: string, field: ApprovalEntry["field"], value: string | number, minute: number, extra: Partial<ApprovalEntry> = {}): ApprovalEntry => ({
    type: "approval",
    id,
    field,
    value,
    reviewed: [],
    approvedBy: "Priya",
    approvedAt: at(minute),
    ...extra,
  });
  const withSaved = (name: "raj" | "sophie" | "daniel", log: LogEntry[]) => orderPageView(sampleOrder(name, activeApprovals(log)), log);

  it("offers a named Approve button for a changed value", () => {
    expect(row(orderPageView(sampleOrder("sophie")), "widthMm").action).toEqual({ kind: "approve", value: 1300, buttonLabel: "Approve 1300 mm" });
    expect(row(orderPageView(sampleOrder("daniel")), "taps").action).toMatchObject({ buttonLabel: "Approve Wall-mounted Mixer, Brushed Brass" });
  });

  it("offers a choice when the words don't say which option", () => {
    expect(row(orderPageView(sampleOrder("raj")), "paintColour").action).toEqual({
      kind: "choose",
      options: [
        { value: "Lichen Green", label: "Lichen Green" },
        { value: "Forest Green", label: "Forest Green" },
      ],
      chooseFirstMessage: "Please choose Lichen Green or Forest Green first.",
    });
  });

  it("lists options in plain English", () => {
    expect(orList(["Lichen Green"])).toBe("Lichen Green");
    expect(orList(["1200 mm", "1300 mm", "1400 mm"])).toBe("1200 mm, 1300 mm or 1400 mm");
  });

  it("shows who approved a field, with the id to withdraw it", () => {
    const view = withSaved("sophie", [approval("a1", "widthMm", 1300, 5)]);
    expect(row(view, "widthMm")).toMatchObject({
      status: "confirmed",
      action: { kind: "none", reason: null },
      approved: { label: "Approved by Priya, Fri 11 Dec 2026, 14:05", approvalId: "a1" },
    });
    expect(view.card.summary).toBe("Needs staff check: stone top");
  });

  it("lists the history newest first, with what was checked and whether it's in use", () => {
    const log: LogEntry[] = [
      approval("a1", "widthMm", 1300, 5, { reviewed: ["Changed: was 1100 mm"] }),
      approval("a2", "stoneTop", "Arabescato Marble", 6),
      { type: "withdrawal", id: "w1", approvalId: "a2", withdrawnBy: "Sam", withdrawnAt: at(9) },
      approval("a3", "stoneTop", "White Quartz", 10),
    ];
    expect(withSaved("sophie", log).history).toEqual([
      {
        id: "a3",
        text: "Approved Stone top: White Quartz",
        byLine: "Priya, Fri 11 Dec 2026, 14:10",
        reviewed: [],
        state: HISTORY_STATES.notInUse,
      },
      { id: "w1", text: "Withdrew the approval of Stone top: Arabescato Marble", byLine: "Sam, Fri 11 Dec 2026, 14:09", reviewed: [], state: null },
      { id: "a2", text: "Approved Stone top: Arabescato Marble", byLine: "Priya, Fri 11 Dec 2026, 14:06", reviewed: [], state: HISTORY_STATES.withdrawn },
      {
        id: "a1",
        text: "Approved Width (mm): 1300 mm",
        byLine: "Priya, Fri 11 Dec 2026, 14:05",
        reviewed: ["Changed: was 1100 mm"],
        state: HISTORY_STATES.inUse,
      },
    ]);
  });

  it("describes a choice and a note approval", () => {
    const choice = approval("c1", "paintColour", "Forest Green", 1, { choseFrom: ["Lichen Green", "Forest Green"] });
    expect(withSaved("raj", [choice]).history[0].text).toBe("Chose Paint colour: Forest Green (chosen from Lichen Green or Forest Green)");
    const note = approval("n1", "note", "Customer wants soft-close drawers", 2);
    expect(approvalHistory([note], null)[0]).toMatchObject({
      text: "Approved Note for the sheet: “Customer wants soft-close drawers”",
      state: HISTORY_STATES.notInUse,
    });
  });

  it("an unverified note can be approved until someone does, then shows who", () => {
    const order = sampleOrder("emma");
    if (!order.result.ok) throw new Error("expected a result");
    const note = { text: "Customer wants soft-close drawers", status: "unverified" as const, evidence: [], problems: [], approval: null };
    order.result.spec.details.notes.push(note);
    expect(orderPageView(order).notes.at(-1)).toMatchObject({ canApprove: true, approved: null, text: note.text });
    order.result.spec.details.notes[order.result.spec.details.notes.length - 1] = {
      ...note,
      approval: { id: "n1", field: "note", value: note.text, approvedBy: "Priya", approvedAt: at(3) },
    };
    expect(orderPageView(order).notes.at(-1)).toMatchObject({
      canApprove: false,
      statusLabel: NOTE_LABELS.approved,
      approved: { label: "Approved by Priya, Fri 11 Dec 2026, 14:03", approvalId: "n1" },
    });
    expect(orderPageView(order).notes[0]).toMatchObject({ verified: true, canApprove: false });
  });
});

describe("savedAnnouncement", () => {
  const width: ApprovalEntry = { type: "approval", id: "a1", field: "widthMm", value: 1300, reviewed: [], approvedBy: "Priya", approvedAt: "2026-12-11T14:05:00.000Z" };
  const taps: ApprovalEntry = { ...width, id: "a2", field: "taps", value: "Deck Mixer, Brushed Brass", quantity: 2 };
  const note: ApprovalEntry = { ...width, id: "a3", field: "note", value: "Soft-close drawers" };
  const withdrawal: LogEntry = { type: "withdrawal", id: "w1", approvalId: "a1", withdrawnBy: "Sam", withdrawnAt: "2026-12-11T14:10:00.000Z" };

  it("says what was approved: field, then value", () => {
    expect(savedAnnouncement([width], width)).toBe("Approved: Width (mm) 1300 mm");
    expect(savedAnnouncement([taps], taps)).toBe("Approved: Taps Deck Mixer, Brushed Brass × 2");
    expect(savedAnnouncement([note], note)).toBe("Approved: Note for the sheet “Soft-close drawers”");
  });

  it("says what was withdrawn", () => {
    expect(savedAnnouncement([width, withdrawal], withdrawal)).toBe("Withdrawn: Width (mm) 1300 mm");
    expect(savedAnnouncement([withdrawal], withdrawal)).toBe("Withdrawn");
  });
});

describe("orderPageView: chase draft", () => {
  it("Emma (ready to quote) has nothing to ask", () => {
    expect(orderPageView(sampleOrder("emma")).chase).toEqual({ kind: "none", message: NOTHING_TO_ASK.ready });
  });

  it("Sophie has nothing to ask the customer: her changes are for staff to approve", () => {
    expect(orderPageView(sampleOrder("sophie")).chase).toEqual({ kind: "none", message: NOTHING_TO_ASK.staffOnly });
  });

  it("Raj gets a WhatsApp draft by default, with a draft for every channel", () => {
    const chase = orderPageView(sampleOrder("raj")).chase;
    if (chase?.kind !== "draft") throw new Error("expected a draft");
    expect(chase.defaultChannel).toBe("WhatsApp");
    expect(chase.asksAbout).toBe("paint colour, taps and waste");
    expect(Object.keys(chase.drafts)).toEqual(["WhatsApp", "Email", "Instagram"]);
    expect(chase.drafts.Email.subject).not.toBeNull();
  });

  it("once staff choose Raj's paint colour, the draft stops asking about it", () => {
    const approval = { field: "paintColour" as const, value: "Lichen Green", approvedBy: "Priya", approvedAt: "2026-12-11T14:05:00Z" };
    const chase = orderPageView(sampleOrder("raj", [approval])).chase;
    if (chase?.kind !== "draft") throw new Error("expected a draft");
    expect(chase.asksAbout).toBe("taps and waste");
    expect(chase.drafts.WhatsApp.body).not.toContain("Lichen");
  });

  it("Daniel's draft is an email (his latest message), asking only about the waste", () => {
    const chase = orderPageView(sampleOrder("daniel")).chase;
    if (chase?.kind !== "draft") throw new Error("expected a draft");
    expect(chase.defaultChannel).toBe("Email");
    expect(chase.asksAbout).toBe("waste");
  });

  it("no chase when Claude's answer couldn't be used", () => {
    expect(orderPageView(buildOrder("x", null, null)).chase).toBeNull();
  });
});

describe("orderPageView: sheet row", () => {
  it("Emma (Ready to quote) has a row to preview, in the sheet's column order", () => {
    const sheet = orderPageView(sampleOrder("emma")).sheet;
    if (sheet?.kind !== "row") throw new Error("expected a row");
    expect(sheet.columns[0]).toEqual({ name: "Order ID", value: "" });
    expect(sheet.columns[1]).toEqual({ name: "Customer", value: "Emma Clarke" });
    expect(sheet.columns.map((c) => c.value)).toEqual(sheet.cells);
    expect(sheet.yearToConfirm).toBeNull();
  });

  it("orders that aren't ready say so", () => {
    expect(orderPageView(sampleOrder("raj")).sheet).toEqual({ kind: "not-ready", message: SHEET_NOT_READY });
  });

  it("no sheet section when Claude's answer couldn't be used", () => {
    expect(orderPageView(buildOrder("x", null, null)).sheet).toBeNull();
  });
});

describe("orderPageView: notes show the customer's own words", () => {
  it("Emma's note is 'Quoted from the customer', with her quote beside it", () => {
    const [note] = orderPageView(sampleOrder("emma")).notes;
    expect(note.statusLabel).toBe("Quoted from the customer");
    expect(note.customerQuotes.map((q) => [q.quote, q.senderLabel])).toEqual([
      ["our plumber has already put the pipes in the wall.", "Emma Clarke"],
    ]);
  });

  it("the sheet preview lists where each part of Notes comes from", () => {
    const sheet = orderPageView(sampleOrder("emma")).sheet;
    if (sheet?.kind !== "row") throw new Error("expected a row");
    expect(sheet.noteSources).toEqual([
      {
        text: "Tap pipework already in wall",
        sources: ["“our plumber has already put the pipes in the wall.” (Emma Clarke, Tue 17 Nov 2026, 20:05)"],
      },
    ]);
  });

  it("Sophie's 'Taps x2' comes from her taps quote", () => {
    const at = "2026-12-11T14:05:00Z";
    const sheet = orderPageView(
      sampleOrder("sophie", [
        { field: "widthMm", value: 1300, approvedBy: "Priya", approvedAt: at },
        { field: "stoneTop", value: "Arabescato Marble", approvedBy: "Priya", approvedAt: at },
      ]),
    ).sheet;
    if (sheet?.kind !== "row") throw new Error("expected a row");
    expect(sheet.noteSources[0]).toEqual({
      text: "Taps x2",
      sources: [expect.stringMatching(/^“Taps: Deck Mixer, Brushed Brass x2\.” \(Sophie Turner, /)],
    });
  });
});
