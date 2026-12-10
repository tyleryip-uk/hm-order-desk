import { describe, expect, it } from "vitest";
import { sampleConversation } from "@/test/samples";
import { checkProductField, decideStatus, type ProposedProductField } from "./status";

const emma = sampleConversation("emma").messages;
const raj = sampleConversation("raj").messages;
const sophie = sampleConversation("sophie").messages;
const daniel = sampleConversation("daniel").messages;

describe("decideStatus", () => {
  const base = { hasValue: true, evidenceOk: true, supported: true, problems: [], candidates: [] };

  it("no value → missing", () => {
    expect(decideStatus({ ...base, hasValue: false }).status).toBe("missing");
  });

  it("evidence failure beats everything else → unverified", () => {
    expect(decideStatus({ ...base, evidenceOk: false, supported: false, problems: ["x"] }).status).toBe("unverified");
  });

  it("not supported → conflict", () => {
    expect(decideStatus({ ...base, supported: false, candidates: ["A", "B"] })).toEqual({
      status: "conflict",
      problems: [],
      candidates: ["A", "B"],
    });
  });

  it("a catalogue problem → conflict", () => {
    expect(decideStatus({ ...base, problems: ["Not in catalogue"] }).status).toBe("conflict");
  });

  it("all checks pass → confirmed", () => {
    expect(decideStatus(base)).toEqual({ status: "confirmed", problems: [], candidates: [] });
  });
});

describe("checkProductField: Emma, everything confirmed", () => {
  const fields: ProposedProductField[] = [
    { field: "widthMm", value: 1000, evidence: [{ quote: "The space is 1000mm wide.", messageId: "m1" }] },
    { field: "heightMm", value: 550, evidence: [{ quote: "550mm high and 460mm deep it is", messageId: "m3" }] },
    { field: "depthMm", value: 460, evidence: [{ quote: "550mm high and 460mm deep it is", messageId: "m3" }] },
    { field: "paintColour", value: "Heron Grey", evidence: [{ quote: "painted in Heron Grey", messageId: "m3" }] },
    { field: "stoneTop", value: "Carrara Marble", evidence: [{ quote: "the Carrara Marble top", messageId: "m3" }] },
    { field: "basin", value: "Oval Undermount Basin", evidence: [{ quote: "Basin: the Oval Undermount Basin.", messageId: "m3" }] },
    { field: "taps", value: "Wall-mounted Mixer, Chrome", evidence: [{ quote: "Taps: Wall-mounted Mixer, Chrome", messageId: "m3" }] },
    { field: "waste", value: "Click-clack Waste, Chrome", evidence: [{ quote: "the Click-clack Waste, Chrome to match", messageId: "m3" }] },
  ];

  it.each(fields)("$field is confirmed", (proposed) => {
    expect(checkProductField(proposed, emma)).toMatchObject({ status: "confirmed", problems: [] });
  });

  it("a staff suggestion alone can't confirm the height", () => {
    const result = checkProductField(
      { field: "heightMm", value: 550, evidence: [{ quote: "most customers choose 550mm high", messageId: "m2" }] },
      emma,
    );
    expect(result.status).toBe("unverified");
    expect(result.evidence[0].sender).toBe("staff");
  });
});

describe("checkProductField: Raj", () => {
  it("'the dark green one' → conflict with Lichen Green and Forest Green", () => {
    for (const value of ["Lichen Green", "Forest Green"]) {
      const result = checkProductField(
        { field: "paintColour", value, evidence: [{ quote: "the dark green one", messageId: "m5" }] },
        raj,
      );
      expect(result.status).toBe("conflict");
      expect(result.candidates).toEqual(["Lichen Green", "Forest Green"]);
    }
  });

  it("'the round sit on basin please' → confirmed", () => {
    expect(
      checkProductField(
        { field: "basin", value: "Round Sit-on Basin", evidence: [{ quote: "and the round sit on basin please", messageId: "m9" }] },
        raj,
      ).status,
    ).toBe("confirmed");
  });

  it("taps not decided → missing", () => {
    expect(checkProductField({ field: "taps", value: null, evidence: [] }, raj).status).toBe("missing");
  });

  it("'the green one with the brass taps' (about a post) can't confirm brass taps", () => {
    const result = checkProductField(
      {
        field: "taps",
        value: "Deck Mixer, Brushed Brass",
        evidence: [{ quote: "the green one with the brass taps", messageId: "m1" }],
      },
      raj,
    );
    expect(result.status).toBe("conflict");
  });
});

describe("checkProductField: Daniel", () => {
  it("brushed brass + wall-mounted → confirmed, sender and time from the real message", () => {
    const result = checkProductField(
      {
        field: "taps",
        value: "Wall-mounted Mixer, Brushed Brass",
        evidence: [
          { quote: "We don't do gold, but our Brushed Brass finish is very close.", messageId: "m4" },
          { quote: "Brushed brass sounds good for the taps – wall-mounted please.", messageId: "m5" },
        ],
      },
      daniel,
    );
    expect(result.status).toBe("confirmed");
    expect(result.evidence.map((e) => [e.sender, e.timestamp])).toEqual([
      ["staff", "2026-11-26T09:30"],
      ["customer", "2026-11-26T19:22"],
    ]);
  });

  it("'gold taps' → conflict: not in the catalogue", () => {
    const result = checkProductField(
      { field: "taps", value: "gold taps", evidence: [{ quote: "with gold taps if you do them?", messageId: "m3" }] },
      daniel,
    );
    expect(result.status).toBe("conflict");
    expect(result.problems).toContain("\"gold taps\" isn't a tap in our catalogue.");
  });

  it("an invented quote → unverified", () => {
    expect(
      checkProductField(
        { field: "waste", value: "Click-clack Waste, Brushed Brass", evidence: [{ quote: "brass click-clack please", messageId: "m5" }] },
        daniel,
      ).status,
    ).toBe("unverified");
  });
});

describe("checkProductField: Sophie", () => {
  it("1300 mm width is confirmed", () => {
    expect(
      checkProductField(
        { field: "widthMm", value: 1300, evidence: [{ quote: "let's make it 1300mm wide", messageId: "m3" }] },
        sophie,
      ).status,
    ).toBe("confirmed");
  });

  it("a cross-field rule problem passed in → conflict", () => {
    const result = checkProductField(
      { field: "widthMm", value: 1100, evidence: [{ quote: "Width 1100mm please", messageId: "m1" }] },
      sophie,
      ["Double Undermount Basins need a width of at least 1200 mm (this order is 1100 mm)."],
    );
    expect(result.status).toBe("conflict");
  });

  it("a width off the 50 mm step → conflict with the widths either side", () => {
    const result = checkProductField(
      { field: "widthMm", value: 1320, evidence: [{ quote: "the wall is actually 1320mm", messageId: "m3" }] },
      sophie,
    );
    expect(result).toMatchObject({ status: "conflict", candidates: ["1300", "1350"] });
  });
});
