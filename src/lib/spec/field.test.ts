import { describe, expect, it } from "vitest";
import { sampleConversation } from "@/test/samples";
import { checkField, formatTimestamp, type FieldKind, type FieldOptions } from "./field";
import { CANT_APPROVE } from "./status";
import type { Approval } from "./types";

const emma = sampleConversation("emma").messages;
const raj = sampleConversation("raj").messages;
const sophie = sampleConversation("sophie").messages;
const daniel = sampleConversation("daniel").messages;

const width: FieldKind = { kind: "size", field: "widthMm" };
const height: FieldKind = { kind: "size", field: "heightMm" };
const paint: FieldKind = { kind: "option", field: "paintColour" };
const taps: FieldKind = { kind: "option", field: "taps" };
const stone: FieldKind = { kind: "option", field: "stoneTop" };

const opts = (name: string, approvalField: FieldOptions["approvalField"], approvals: Approval[] = []): FieldOptions => ({
  name,
  approvalField,
  approvals,
});
const approve = (field: Approval["field"], value: string | number, approvedAt = "2026-12-10T10:00:00Z"): Approval => ({
  field,
  value,
  approvedBy: "Priya",
  approvedAt,
});

describe("basic checks", () => {
  it("a staff suggestion alone can't confirm Emma's height", () => {
    const f = checkField(height, { value: 550, evidence: [{ quote: "most customers choose 550mm high", messageId: "m2" }] }, emma, opts("height", "heightMm"));
    expect(f.status).toBe("unverified");
    expect(f.evidence[0]).toMatchObject({ verified: true, sender: "staff" });
  });

  it("'gold taps' → conflict: not in the catalogue, and approval can't fix it", () => {
    const f = checkField(
      taps,
      { value: "gold taps", evidence: [{ quote: "with gold taps if you do them?", messageId: "m3" }] },
      daniel,
      opts("taps", "taps", [approve("taps", "gold taps")]),
    );
    expect(f.status).toBe("conflict");
    expect(f.problems).toContain("\"gold taps\" isn't a tap in our catalogue.");
    expect(f.approval).toBeNull();
  });

  it("an invented quote → unverified, with the reason kept on the quote", () => {
    const f = checkField(
      { kind: "option", field: "waste" },
      { value: "Click-clack Waste, Brushed Brass", evidence: [{ quote: "brass click-clack please", messageId: "m5" }] },
      daniel,
      opts("waste", "waste"),
    );
    expect(f.status).toBe("unverified");
    expect(f.evidence[0]).toMatchObject({ verified: false, problem: expect.stringMatching(/word for word/) });
  });

  it("a width off the 50 mm step → conflict with the widths either side", () => {
    const f = checkField(width, { value: 1320, evidence: [{ quote: "the wall is actually 1320mm", messageId: "m3" }] }, sophie, opts("width", "widthMm"));
    expect(f).toMatchObject({ status: "conflict", candidates: [1300, 1350] });
  });

  it("rule problems from other fields → conflict", () => {
    const f = checkField(width, { value: 1100, evidence: [{ quote: "Width 1100mm please", messageId: "m1" }] }, sophie, {
      ...opts("width", "widthMm"),
      ruleProblems: ["Double Undermount Basins need a width of at least 1200 mm (this order is 1100 mm)."],
    });
    expect(f.status).toBe("conflict");
  });

  it("nothing decided → missing, no problems listed", () => {
    expect(checkField(taps, { value: null, evidence: [] }, raj, opts("taps", "taps"))).toMatchObject({
      status: "missing",
      problems: [],
    });
  });

  it("a delivery town must be in the customer's words", () => {
    const ok = checkField({ kind: "mentioned-text" }, { value: "Leeds", evidence: [{ quote: "Delivery to our new flat in Leeds", messageId: "m5" }] }, daniel, opts("delivery town", "deliveryTown"));
    const wrong = checkField({ kind: "mentioned-text" }, { value: "York", evidence: [{ quote: "Delivery to our new flat in Leeds", messageId: "m5" }] }, daniel, opts("delivery town", "deliveryTown"));
    expect(ok.status).toBe("confirmed");
    expect(wrong.status).toBe("conflict");
  });
});

describe("ambiguous wording: Raj's 'the dark green one'", () => {
  const proposed = {
    value: null,
    evidence: [{ quote: "colour wise the dark green one from your post", messageId: "m5" }],
    candidates: ["Lichen Green", "Forest Green"],
  };

  it("no value, two candidates → conflict, asks a person to choose", () => {
    const f = checkField(paint, proposed, raj, opts("paint colour", "paintColour"));
    expect(f).toMatchObject({ value: null, status: "conflict", candidates: ["Lichen Green", "Forest Green"] });
    expect(f.problems).toEqual(["The customer's words could mean Lichen Green or Forest Green. Please choose one."]);
  });

  it("a model guess of Lichen Green is still conflict with both candidates", () => {
    const f = checkField(paint, { ...proposed, value: "Lichen Green" }, raj, opts("paint colour", "paintColour"));
    expect(f).toMatchObject({ status: "conflict", candidates: ["Lichen Green", "Forest Green"] });
  });

  it("approval must be a choice of one candidate: choosing Forest Green confirms it", () => {
    const f = checkField(paint, proposed, raj, opts("paint colour", "paintColour", [approve("paintColour", "Forest Green")]));
    expect(f).toMatchObject({ value: "Forest Green", status: "confirmed", candidates: [], problems: [] });
    expect(f.approval).toEqual(approve("paintColour", "Forest Green"));
  });

  it("an approval that isn't one of the candidates doesn't apply", () => {
    const f = checkField(paint, proposed, raj, opts("paint colour", "paintColour", [approve("paintColour", "Heron Grey")]));
    expect(f).toMatchObject({ value: null, status: "conflict", approval: null });
    expect(f.problems.at(-1)).toMatch(/doesn't match the current value/);
  });

  it("the latest approval wins; earlier ones stay in the audit trail", () => {
    const trail = [
      approve("paintColour", "Lichen Green", "2026-12-10T09:00:00Z"),
      approve("paintColour", "Forest Green", "2026-12-10T11:00:00Z"),
    ];
    expect(checkField(paint, proposed, raj, opts("paint colour", "paintColour", trail)).value).toBe("Forest Green");
  });
});

describe("changed decisions: Sophie", () => {
  const widthProposal = {
    value: 1300,
    evidence: [{ quote: "let's make it 1300mm wide and keep the double basins", messageId: "m3" }],
    history: [{ value: 1100, evidence: [{ quote: "Width 1100mm please", messageId: "m1" }] }],
  };

  it("uses the latest value, keeps the earlier one with its quote, and stays conflict", () => {
    const f = checkField(width, widthProposal, sophie, opts("width", "widthMm"));
    expect(f.value).toBe(1300);
    expect(f.status).toBe("conflict");
    expect(f.history).toEqual([
      {
        value: 1100,
        evidence: [{ quote: "Width 1100mm please", messageId: "m1", verified: true, timestamp: "2026-11-11T14:22", sender: "customer" }],
      },
    ]);
    expect(f.problems).toEqual(['Changed: was 1100 mm (11 Nov 14:22, "Width 1100mm please"). Please approve the new value.']);
  });

  it("approving 1300 confirms it, and records who and when", () => {
    const f = checkField(width, widthProposal, sophie, opts("width", "widthMm", [approve("widthMm", 1300)]));
    expect(f.status).toBe("confirmed");
    expect(f.approval).toMatchObject({ value: 1300, approvedBy: "Priya" });
    expect(f.history).toHaveLength(1);
  });

  it("approving the old value 1100 changes nothing", () => {
    const f = checkField(width, widthProposal, sophie, opts("width", "widthMm", [approve("widthMm", 1100)]));
    expect(f.status).toBe("conflict");
    expect(f.approval).toBeNull();
  });

  it("an invented quote for the earlier value → unverified, and approval can't override it", () => {
    const f = checkField(
      width,
      { ...widthProposal, history: [{ value: 1100, evidence: [{ quote: "1100mm wide please", messageId: "m1" }] }] },
      sophie,
      opts("width", "widthMm", [approve("widthMm", 1300)]),
    );
    expect(f.status).toBe("unverified");
    expect(f.approval).toBeNull();
    expect(f.problems[0]).toMatch(/^Earlier value 1100 mm:/);
  });

  it("an 'earlier' value from a later message → conflict that approval can't clear", () => {
    const f = checkField(
      width,
      {
        value: 1100,
        evidence: [{ quote: "Width 1100mm please", messageId: "m1" }],
        history: [{ value: 1300, evidence: [{ quote: "let's make it 1300mm wide", messageId: "m3" }] }],
      },
      sophie,
      opts("width", "widthMm", [approve("widthMm", 1100)]),
    );
    expect(f.status).toBe("conflict");
    expect(f.problems).toContain(
      "The earlier value 1300 mm comes from a later message than 1100 mm. Check which is the customer's latest choice.",
    );
  });

  it("stone top: Arabescato is used, White Quartz kept as history", () => {
    const f = checkField(
      stone,
      {
        value: "Arabescato Marble",
        evidence: [{ quote: "Arabescato Marble please instead of the quartz", messageId: "m3" }],
        history: [{ value: "White Quartz", evidence: [{ quote: "Top: White Quartz.", messageId: "m1" }] }],
      },
      sophie,
      opts("stone top", "stoneTop"),
    );
    expect(f.status).toBe("conflict");
    expect(f.problems).toEqual(['Changed: was White Quartz (11 Nov 14:22, "Top: White Quartz."). Please approve the new value.']);
  });
});

describe("formatTimestamp", () => {
  it("shows day, month and time", () => {
    expect(formatTimestamp("2026-11-18T12:31:09")).toBe("18 Nov 12:31");
    expect(formatTimestamp(null)).toBe("unknown time");
  });
});

describe("numbers the customer must have written can't be approved into being", () => {
  it("the reviewer's case: a width of 550 quoting '550mm high' is blocked, even with an approval", () => {
    const f = checkField(
      width,
      { value: 550, evidence: [{ quote: "Perfect, 550mm high and 460mm deep it is.", messageId: "m3" }] },
      emma,
      opts("width", "widthMm", [approve("widthMm", 550)]),
    );
    expect(f).toMatchObject({ status: "conflict", approval: null, action: { kind: "none", reason: CANT_APPROVE.blocking } });
    expect(f.problems).toContain("The customer's words give 550 mm for the height, not the width.");
  });

  it("a size that isn't in the customer's words at all is blocked", () => {
    const f = checkField(width, { value: 1200, evidence: [{ quote: "The space is 1000mm wide.", messageId: "m1" }] }, emma, opts("width", "widthMm"));
    expect(f).toMatchObject({ status: "conflict", action: { kind: "none", reason: CANT_APPROVE.blocking } });
    expect(f.problems).toContain("The customer's words don't mention 1200 mm for the width.");
  });

  it("a size said no to is still blocked", () => {
    const f = checkField(width, { value: 1100, evidence: [{ quote: "not 1100mm", messageId: "m1" }] }, [{ ...emma[0], text: "not 1100mm, make it 1300mm wide" }], opts("width", "widthMm"));
    expect(f.status).toBe("conflict");
    expect(f.problems).toContain("The customer's words say no to 1100 mm for the width.");
  });

  it("a size given without its measurement can be approved by a person", () => {
    const messages = [{ ...emma[0], text: "We need 1300 x 550 x 460 please." }];
    const evidence = [{ quote: "1300 x 550 x 460", messageId: "m1" }];
    const before = checkField(width, { value: 1300, evidence }, messages, opts("width", "widthMm"));
    expect(before).toMatchObject({ status: "conflict", action: { kind: "approve", value: 1300 } });
    const after = checkField(width, { value: 1300, evidence }, messages, opts("width", "widthMm", [approve("widthMm", 1300)]));
    expect(after.status).toBe("confirmed");
  });

  it("size options are only offered if the customer gave that size for this measurement", () => {
    const messages = [{ ...emma[0], text: "It's either 1200mm or 1300 wide, and 550 high." }];
    const f = checkField(
      width,
      { value: null, evidence: [{ quote: "It's either 1200mm or 1300 wide, and 550 high.", messageId: "m1" }], candidates: [1200, 1300, 1400, 550] },
      messages,
      opts("width", "widthMm"),
    );
    // 1200 has no measurement word (offered), 1300 is the width (offered), 1400 isn't there, 550 is the height.
    expect(f.candidates).toEqual([1200, 1300]);
    expect(f.action).toEqual({ kind: "choose", options: [1200, 1300] });
  });

  it("no size options left → missing", () => {
    const f = checkField(width, { value: null, evidence: [], candidates: [1400] }, emma, opts("width", "widthMm"));
    expect(f).toMatchObject({ status: "missing", candidates: [] });
  });
});

describe("delivery week: the date must be in the customer's words", () => {
  const week: FieldKind = { kind: "delivery-week" };
  const daniels = [{ quote: "ideally in the week of 18 January", messageId: "m5" }];

  it("Daniel: 'the week of 18 January' is confirmed from his own words", () => {
    const f = checkField(week, { value: "the week of 18 January", evidence: daniels }, daniel, opts("delivery week", "deliveryWeek"));
    expect(f.status).toBe("confirmed");
  });

  it("the reviewer's case: an invented date backed by an unrelated quote is blocked, even with an approval", () => {
    const f = checkField(
      week,
      { value: "the week of 25 January", evidence: [{ quote: "Can you send us a quote?", messageId: "m3" }] },
      emma,
      opts("delivery week", "deliveryWeek", [approve("deliveryWeek", "the week of 25 January")]),
    );
    expect(f).toMatchObject({ status: "conflict", approval: null, action: { kind: "none", reason: CANT_APPROVE.blocking } });
    expect(f.problems).toContain("The customer's words don't give the date 25 Jan.");
  });

  it("a different date from the customer's is blocked", () => {
    const f = checkField(week, { value: "w/c 25 January", evidence: daniels }, daniel, opts("delivery week", "deliveryWeek"));
    expect(f.problems).toContain("The customer's words don't give the date 25 Jan.");
  });

  it("a year the customer didn't give is blocked", () => {
    const f = checkField(week, { value: "the week of 18 January 2027", evidence: daniels }, daniel, opts("delivery week", "deliveryWeek"));
    expect(f.problems).toContain("The customer's words don't give the date 18 Jan 2027.");
  });

  it("ordinals and short months match: '18th Jan' is the same date", () => {
    const f = checkField(week, { value: "w/c 18th Jan", evidence: daniels }, daniel, opts("delivery week", "deliveryWeek"));
    expect(f.status).toBe("confirmed");
  });

  it("wording that isn't a date is checked like a town (a person can approve it)", () => {
    const messages = [{ ...emma[0], text: "Delivery in early spring would be great." }];
    const evidence = [{ quote: "Delivery in early spring would be great.", messageId: "m1" }];
    expect(checkField(week, { value: "early spring", evidence }, messages, opts("delivery week", "deliveryWeek")).status).toBe("confirmed");
    const vague = checkField(week, { value: "spring", evidence: [{ quote: "Delivery in early spring", messageId: "m1" }] }, messages, opts("delivery week", "deliveryWeek"));
    expect(vague.status).toBe("confirmed");
    const notSaid = checkField(week, { value: "late summer", evidence }, messages, opts("delivery week", "deliveryWeek"));
    expect(notSaid).toMatchObject({ status: "conflict", action: { kind: "approve", value: "late summer" } });
  });
});
