import { describe, expect, it } from "vitest";
import { danielProposal, emmaProposal, rajProposal, sophieProposal } from "@/test/proposals";
import { sampleConversation } from "@/test/samples";
import { buildOrderSpec, type OrderProposal } from "./build";
import { sheetNotes } from "@/lib/sheet/notes";
import { CANT_APPROVE } from "./status";
import { summariseOrder } from "./summary";
import { PRODUCT_FIELDS, type Approval, type OrderSpec } from "./types";

const approve = (field: Approval["field"], value: string | number, quantity?: number): Approval => ({
  field,
  value,
  approvedBy: "Priya",
  approvedAt: "2026-12-10T10:00:00Z",
  ...(quantity !== undefined ? { quantity } : {}),
});

const statuses = (spec: OrderSpec) => Object.fromEntries(PRODUCT_FIELDS.map((f) => [f, spec.product[f].status]));

describe("Emma: complete spec", () => {
  const spec = buildOrderSpec(emmaProposal, sampleConversation("emma"));

  it("every field is confirmed", () => {
    for (const f of PRODUCT_FIELDS) expect(spec.product[f], f).toMatchObject({ status: "confirmed", problems: [] });
  });

  it("is ready to quote", () => {
    expect(summariseOrder(spec).text).toBe("Ready to quote");
    expect(spec.details).toMatchObject({ customer: "Emma Clarke", channel: "Email" });
  });
});

describe("Raj: taps and waste missing, paint colour ambiguous", () => {
  const conversation = sampleConversation("raj");

  it("has the expected statuses", () => {
    const spec = buildOrderSpec(rajProposal, conversation);
    expect(statuses(spec)).toEqual({
      widthMm: "confirmed",
      heightMm: "confirmed",
      depthMm: "confirmed",
      paintColour: "conflict",
      stoneTop: "confirmed",
      basin: "confirmed",
      taps: "missing",
      waste: "missing",
    });
    expect(spec.product.paintColour.candidates).toEqual(["Lichen Green", "Forest Green"]);
    expect(summariseOrder(spec).text).toBe("Waiting on customer: taps, waste · Needs staff check: paint colour");
  });

  it("after staff choose Forest Green, only the customer's decisions remain", () => {
    const spec = buildOrderSpec(rajProposal, conversation, [approve("paintColour", "Forest Green")]);
    expect(spec.product.paintColour).toMatchObject({ value: "Forest Green", status: "confirmed" });
    expect(summariseOrder(spec).text).toBe("Waiting on customer: taps, waste");
  });
});

describe("Sophie: changed width and stone top, double basin rule", () => {
  const conversation = sampleConversation("sophie");

  it("width and stone top need a staff check; the double basin passes at 1300 mm", () => {
    const spec = buildOrderSpec(sophieProposal, conversation);
    expect(statuses(spec)).toEqual({
      widthMm: "conflict",
      heightMm: "confirmed",
      depthMm: "confirmed",
      paintColour: "confirmed",
      stoneTop: "conflict",
      basin: "confirmed",
      taps: "confirmed",
      waste: "confirmed",
    });
    expect(spec.product.widthMm.history.map((h) => h.value)).toEqual([1100]);
    expect(spec.product.stoneTop.history.map((h) => h.value)).toEqual(["White Quartz"]);
    expect(spec.product.taps).toMatchObject({ value: "Deck Mixer, Brushed Brass", quantity: 2, status: "confirmed" });
    expect(sheetNotes(spec)).toBe("Taps x2");
    expect(summariseOrder(spec).text).toBe("Needs staff check: width, stone top");
  });

  it("is ready to quote once both changes are approved", () => {
    const spec = buildOrderSpec(sophieProposal, conversation, [
      approve("widthMm", 1300),
      approve("stoneTop", "Arabescato Marble"),
    ]);
    expect(summariseOrder(spec).text).toBe("Ready to quote");
  });

  it("if 1100 mm were the latest width, the double basin rule flags width and basin", () => {
    const wrong: OrderProposal = {
      ...sophieProposal,
      product: {
        ...sophieProposal.product,
        widthMm: { value: 1100, evidence: [{ quote: "Width 1100mm please", messageId: "m1" }] },
      },
    };
    const spec = buildOrderSpec(wrong, conversation, [approve("widthMm", 1100), approve("basin", "Double Undermount Basins")]);
    const rule = "Double Undermount Basins need a width of at least 1200 mm (this order is 1100 mm).";
    expect(spec.product.widthMm).toMatchObject({ status: "conflict", problems: [rule] });
    expect(spec.product.basin).toMatchObject({ status: "conflict", problems: [rule] });
  });
});

describe("Daniel: two channels, gold taps, partner", () => {
  const conversation = sampleConversation("daniel");

  it("taps changed from gold need a staff check; waste is missing; partner recorded", () => {
    const spec = buildOrderSpec(danielProposal, conversation);
    expect(statuses(spec)).toEqual({
      widthMm: "confirmed",
      heightMm: "confirmed",
      depthMm: "confirmed",
      paintColour: "confirmed",
      stoneTop: "confirmed",
      basin: "confirmed",
      taps: "conflict",
      waste: "missing",
    });
    expect(spec.product.taps.value).toBe("Wall-mounted Mixer, Brushed Brass");
    expect(spec.product.taps.history.map((h) => h.value)).toEqual(["gold taps"]);
    expect(spec.details.partner).toMatchObject({ value: "Hart Interiors", status: "confirmed" });
    expect(spec.details.deliveryTown).toMatchObject({ value: "Leeds", status: "confirmed" });
    expect(spec.details.deliveryWeek).toMatchObject({ value: "the week of 18 January", status: "confirmed" });
    expect(spec.details.channel).toBe("Instagram");
    expect(summariseOrder(spec).text).toBe("Waiting on customer: waste · Needs staff check: taps");
  });

  it("once taps are approved, only the waste is outstanding", () => {
    const spec = buildOrderSpec(danielProposal, conversation, [approve("taps", "Wall-mounted Mixer, Brushed Brass")]);
    expect(summariseOrder(spec)).toMatchObject({ readyToQuote: false, text: "Waiting on customer: waste" });
  });

  it("an unverified partner needs a staff check even though partners are optional", () => {
    const spec = buildOrderSpec(
      { ...danielProposal, partner: { value: "Hart Interiors", evidence: [{ quote: "Hart Interiors sent us", messageId: "m1" }] } },
      conversation,
      [approve("taps", "Wall-mounted Mixer, Brushed Brass")],
    );
    expect(summariseOrder(spec).text).toBe("Waiting on customer: waste · Needs staff check: partner");
  });
});

describe("Taps quantity: a double basin usually has 2 taps", () => {
  const conversation = sampleConversation("sophie");
  const sophieTaps = sophieProposal.product.taps;
  const withTaps = (taps: OrderProposal["product"]["taps"]): OrderProposal => ({
    ...sophieProposal,
    product: { ...sophieProposal.product, taps },
  });
  const changesApproved = [approve("widthMm", 1300), approve("stoneTop", "Arabescato Marble")];
  const expectation =
    "Double Undermount Basins usually have 2 taps, but this order has 1 tap. Please check with the customer, or approve if 1 tap is right.";

  it("with no quantity, taps default to 1 and need a staff check", () => {
    const spec = buildOrderSpec(withTaps({ ...sophieTaps, quantity: null }), conversation, changesApproved);
    expect(spec.product.taps).toMatchObject({ quantity: 1, status: "conflict", problems: [expectation] });
    expect(spec.product.basin.status).toBe("confirmed");
    expect(summariseOrder(spec).text).toBe("Needs staff check: taps");
    expect(sheetNotes(spec)).toBe("");
  });

  it("a staff approval of 1 tap clears the check (it's an expectation, not a hard rule)", () => {
    const spec = buildOrderSpec(withTaps({ ...sophieTaps, quantity: null }), conversation, [
      ...changesApproved,
      approve("taps", "Deck Mixer, Brushed Brass", 1),
    ]);
    expect(spec.product.taps).toMatchObject({ quantity: 1, status: "confirmed" });
    expect(summariseOrder(spec).text).toBe("Ready to quote");
  });

  it("a quantity the customer didn't ask for is blocked, and no approval can clear it", () => {
    const spec = buildOrderSpec(withTaps({ ...sophieTaps, quantity: 3, evidence: [{ quote: "Brushed Brass x2", messageId: "m1" }] }), conversation, [
      ...changesApproved,
      approve("taps", "Deck Mixer, Brushed Brass", 3),
    ]);
    expect(spec.product.taps).toMatchObject({
      status: "conflict",
      approval: null,
      action: { kind: "none", reason: CANT_APPROVE.blocking },
    });
    expect(spec.product.taps.problems).toContain("The customer's words don't say they want 3 taps.");
  });

  it("an approval given for a different quantity doesn't apply", () => {
    const spec = buildOrderSpec(withTaps({ ...sophieTaps, quantity: null }), conversation, [
      ...changesApproved,
      approve("taps", "Deck Mixer, Brushed Brass", 2),
    ]);
    expect(spec.product.taps.status).toBe("conflict");
    expect(spec.product.taps.problems).toContain(
      "An earlier approval (Deck Mixer, Brushed Brass x2, by Priya) doesn't match the current value, so it no longer applies.",
    );
  });

  it("a quantity of 2 that isn't in the customer's words is blocked (sort it with the customer)", () => {
    const spec = buildOrderSpec(
      withTaps({ ...sophieTaps, quantity: 2, evidence: [{ quote: "Taps: Deck Mixer, Brushed Brass", messageId: "m1" }] }),
      conversation,
      changesApproved,
    );
    expect(spec.product.taps).toMatchObject({
      status: "conflict",
      problems: ["The customer's words don't say they want 2 taps."],
    });
  });

  it("a single basin with 1 tap has no check and no taps note", () => {
    const spec = buildOrderSpec(emmaProposal, sampleConversation("emma"));
    expect(spec.product.taps).toMatchObject({ quantity: 1, status: "confirmed" });
    expect(sheetNotes(spec)).toBe("");
  });

  it("a single basin with 2 taps needs a staff check", () => {
    const emma = sampleConversation("emma");
    const spec = buildOrderSpec({ ...emmaProposal, product: { ...emmaProposal.product, taps: { ...emmaProposal.product.taps, quantity: 2 } } }, emma);
    expect(spec.product.taps.status).toBe("conflict");
    expect(spec.product.taps.problems).toContain(
      "Oval Undermount Basin usually has 1 tap, but this order has 2 taps. Please check with the customer, or approve if 2 taps is right.",
    );
  });

  it("isn't checked while the taps are undecided", () => {
    const spec = buildOrderSpec(rajProposal, sampleConversation("raj"));
    expect(spec.product.taps).toMatchObject({ status: "missing", quantity: 1, problems: [] });
  });
});

describe("sheetNotes", () => {
  const conversation = sampleConversation("sophie");
  const wallNote = { text: "Wall measures 1320mm per builder", evidence: [{ quote: "Our builder says the wall is actually 1320mm", messageId: "m3" }] };
  const inventedNote = { text: "Customer wants soft-close drawers", evidence: [{ quote: "soft-close drawers please", messageId: "m3" }] };
  const sophieWith = (notes: OrderProposal["notes"], approvals: Approval[] = []) =>
    buildOrderSpec({ ...sophieProposal, notes }, conversation, approvals);

  it("puts the taps quantity first, then verified notes", () => {
    expect(sheetNotes(sophieWith([wallNote]))).toBe("Taps x2; Wall measures 1320mm per builder");
  });

  it("leaves out an unverified note", () => {
    expect(sheetNotes(sophieWith([wallNote, inventedNote]))).toBe("Taps x2; Wall measures 1320mm per builder");
  });

  it("includes an unverified note once a person approves that exact text", () => {
    const spec = sophieWith([inventedNote], [approve("note", "Customer wants soft-close drawers")]);
    expect(sheetNotes(spec)).toBe("Taps x2; Customer wants soft-close drawers");
  });

  it("doesn't repeat a taps quantity that's also in the notes", () => {
    const tapsNote = { text: "Taps x2", evidence: [{ quote: "Brushed Brass x2", messageId: "m1" }] };
    expect(sheetNotes(sophieWith([tapsNote]))).toBe("Taps x2");
  });

  it("leaves out the quantity when no taps are chosen", () => {
    const spec = sophieWith([]);
    expect(sheetNotes({ ...spec, product: { ...spec.product, taps: { ...spec.product.taps, value: null } } })).toBe("");
  });
});
