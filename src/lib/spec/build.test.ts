import { describe, expect, it } from "vitest";
import { danielProposal, emmaProposal, rajProposal, sophieProposal } from "@/test/proposals";
import { sampleConversation } from "@/test/samples";
import { buildOrderSpec, type OrderProposal } from "./build";
import { summariseOrder } from "./summary";
import { PRODUCT_FIELDS, type Approval, type OrderSpec } from "./types";

const approve = (field: Approval["field"], value: string | number): Approval => ({
  field,
  value,
  approvedBy: "Priya",
  approvedAt: "2026-12-10T10:00:00Z",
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
    expect(spec.details.notes).toEqual(["Taps x2"]);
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
