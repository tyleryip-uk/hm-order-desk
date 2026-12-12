import { describe, expect, it } from "vitest";
import { loadCatalogue, type Catalogue } from "@/lib/catalogue/catalogue";
import { CANT_APPROVE } from "@/lib/spec/status";
import { emptyField, type OrderSpec, type SpecField } from "@/lib/spec/types";
import { sampleOrder } from "@/test/orders";
import { chaseQuestions } from "./questions";

/** Emma's spec (every product field confirmed), with some fields changed for a test. */
function emmaWith(changes: Partial<Record<keyof OrderSpec["product"], Partial<SpecField<string | number>>>>): OrderSpec {
  const order = sampleOrder("emma");
  if (!order.result.ok) throw new Error("Emma's sample should load");
  const spec = structuredClone(order.result.spec);
  for (const [field, change] of Object.entries(changes)) {
    Object.assign(spec.product[field as keyof OrderSpec["product"]], change);
  }
  return spec;
}

const missing = () => emptyField<string | number>();

describe("chaseQuestions", () => {
  it("asks nothing when every field is confirmed", () => {
    expect(chaseQuestions(emmaWith({}))).toEqual([]);
  });

  it("asks which option the customer wants for a missing field, with the catalogue options", () => {
    const [q] = chaseQuestions(emmaWith({ waste: missing() }));
    expect(q).toMatchObject({
      kind: "missing",
      fields: ["waste"],
      options: ["Click-clack Waste, Chrome", "Click-clack Waste, Brushed Brass", "Click-clack Waste, Matt Black", "Slotted Waste, Chrome"],
    });
  });

  it("asks missing sizes together, with no options", () => {
    expect(chaseQuestions(emmaWith({ widthMm: missing(), depthMm: missing() }))).toEqual([
      { kind: "missing", fields: ["widthMm", "depthMm"], options: [] },
    ]);
  });

  it("asks the customer to pick between the candidates of an ambiguous field", () => {
    const paint = {
      value: null,
      status: "conflict" as const,
      candidates: ["Lichen Green", "Forest Green"],
      action: { kind: "choose" as const, options: ["Lichen Green", "Forest Green"] },
    };
    expect(chaseQuestions(emmaWith({ paintColour: paint }))).toEqual([
      { kind: "choose", fields: ["paintColour"], options: ["Lichen Green", "Forest Green"] },
    ]);
  });

  it("writes size candidates in mm", () => {
    const width = { status: "conflict" as const, candidates: [1250, 1300], action: { kind: "choose" as const, options: [1250, 1300] } };
    expect(chaseQuestions(emmaWith({ widthMm: width }))[0].options).toEqual(["1250 mm", "1300 mm"]);
  });

  it("asks the customer to confirm a field approval can't fix (catalogue or rule problem)", () => {
    const taps = { value: "gold taps", status: "conflict" as const, action: { kind: "none" as const, reason: CANT_APPROVE.blocking } };
    const [q] = chaseQuestions(emmaWith({ taps }));
    expect(q.kind).toBe("confirm");
    expect(q.fields).toEqual(["taps"]);
    expect(q.options).toContain("Wall-mounted Mixer, Brushed Brass");
  });

  it("asks the customer to confirm an unverified field, without its value", () => {
    const paint = { value: "mossy sage", status: "unverified" as const, action: { kind: "none" as const, reason: CANT_APPROVE.unverified } };
    const [q] = chaseQuestions(emmaWith({ paintColour: paint }));
    expect(q.kind).toBe("confirm");
    expect(JSON.stringify(q)).not.toContain("mossy sage");
  });

  it("doesn't ask about a conflict staff can approve (e.g. a changed value)", () => {
    const width = { value: 1300, status: "conflict" as const, action: { kind: "approve" as const, value: 1300 } };
    expect(chaseQuestions(emmaWith({ widthMm: width }))).toEqual([]);
  });

  it("keeps the order of the spec table", () => {
    const qs = chaseQuestions(emmaWith({ waste: missing(), heightMm: missing(), paintColour: missing() }));
    expect(qs.map((q) => q.fields)).toEqual([["heightMm"], ["paintColour"], ["waste"]]);
  });
});

describe("chaseQuestions: sample orders", () => {
  const questionsFor = (name: Parameters<typeof sampleOrder>[0]) => {
    const order = sampleOrder(name);
    if (!order.result.ok) throw new Error("sample should load");
    return chaseQuestions(order.result.spec).map((q) => ({ kind: q.kind, fields: q.fields }));
  };

  it("Raj: paint colour to choose, taps and waste missing", () => {
    expect(questionsFor("raj")).toEqual([
      { kind: "choose", fields: ["paintColour"] },
      { kind: "missing", fields: ["taps"] },
      { kind: "missing", fields: ["waste"] },
    ]);
  });

  it("Daniel: only the waste (his taps change is for staff to approve)", () => {
    expect(questionsFor("daniel")).toEqual([{ kind: "missing", fields: ["waste"] }]);
  });

  it("Sophie: nothing (both changes are for staff to approve)", () => {
    expect(questionsFor("sophie")).toEqual([]);
  });

  it("Emma: nothing", () => {
    expect(questionsFor("emma")).toEqual([]);
  });
});

describe("chaseQuestions: waste matching the taps' finish", () => {
  const wasteQuestion = (spec: OrderSpec, cat?: Catalogue) => chaseQuestions(spec, cat).find((q) => q.fields[0] === "waste");

  it("Daniel: his Brushed Brass taps (waiting for a staff OK) match one waste", () => {
    const order = sampleOrder("daniel");
    if (!order.result.ok) throw new Error("sample should load");
    expect(wasteQuestion(order.result.spec)?.matchesTaps).toEqual({ finish: "Brushed Brass", wastes: ["Click-clack Waste, Brushed Brass"] });
  });

  it("confirmed Chrome taps match both Chrome wastes", () => {
    expect(wasteQuestion(emmaWith({ waste: missing() }))?.matchesTaps).toEqual({
      finish: "Chrome",
      wastes: ["Click-clack Waste, Chrome", "Slotted Waste, Chrome"],
    });
  });

  it("Raj: no taps yet, so no match", () => {
    const order = sampleOrder("raj");
    if (!order.result.ok) throw new Error("sample should load");
    expect(wasteQuestion(order.result.spec)?.matchesTaps).toBeUndefined();
  });

  it.each([
    ["unverified taps", { status: "unverified" as const, action: { kind: "none" as const, reason: CANT_APPROVE.unverified } }],
    ["taps with a catalogue problem", { status: "conflict" as const, action: { kind: "none" as const, reason: CANT_APPROVE.blocking } }],
    ["taps the customer must choose", { status: "conflict" as const, action: { kind: "choose" as const, options: ["Deck Mixer, Chrome"] } }],
    ["taps not in the catalogue", { value: "gold taps" }],
  ])("no match for %s", (_, taps) => {
    expect(wasteQuestion(emmaWith({ waste: missing(), taps }))?.matchesTaps).toBeUndefined();
  });

  it("no match when no waste comes in the taps' finish", () => {
    const cat = structuredClone(loadCatalogue());
    cat.taps.find((t) => t.name === "Wall-mounted Mixer, Chrome")!.finish = "Polished Nickel";
    expect(wasteQuestion(emmaWith({ waste: missing() }), cat)?.matchesTaps).toBeUndefined();
  });

  it("only for a missing waste, not one to confirm", () => {
    const waste = { value: "mossy", status: "unverified" as const, action: { kind: "none" as const, reason: CANT_APPROVE.unverified } };
    expect(wasteQuestion(emmaWith({ waste }))?.matchesTaps).toBeUndefined();
  });
});
