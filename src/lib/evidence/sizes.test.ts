import { describe, expect, it } from "vitest";
import { checkSizeSupport, readSizes, type SizeField } from "./sizes";

const read = (quote: string) => readSizes(quote).map(({ mm, field }) => [mm, field]);
const result = (field: SizeField, mm: number, ...quotes: string[]) => checkSizeSupport(field, mm, quotes).result;

describe("readSizes: which measurement a number is for", () => {
  it("uses the nearest measurement word", () => {
    expect(read("The space is 1000mm wide.")).toEqual([[1000, "widthMm"]]);
    expect(read("Perfect, 550mm high and 460mm deep it is.")).toEqual([
      [550, "heightMm"],
      [460, "depthMm"],
    ]);
    expect(read("width is 700mm, we measured twice lol")).toEqual([[700, "widthMm"]]);
    expect(read("height 500 and depth 400 because the door swings in")).toEqual([
      [500, "heightMm"],
      [400, "depthMm"],
    ]);
  });

  it("'I'd' and 'we'd' never make a lone d count as depth", () => {
    expect(read("I'd like it 1300mm wide")).toEqual([[1300, "widthMm"]]);
    expect(read("we'd prefer 460mm deep")).toEqual([[460, "depthMm"]]);
    expect(read("she'd said 1300")).toEqual([[1300, null]]);
    expect(read("1300 mm w")).toEqual([[1300, null]]);
  });

  it("letters attached to the number", () => {
    expect(read("1300w x 550h x 460d")).toEqual([
      [1300, "widthMm"],
      [550, "heightMm"],
      [460, "depthMm"],
    ]);
    expect(read("W1000 H550")).toEqual([
      [1000, "widthMm"],
      [550, "heightMm"],
    ]);
  });

  it("an explicit W x H x D label", () => {
    expect(read("W x H x D: 1300 x 550 x 460")).toEqual([
      [1300, "widthMm"],
      [550, "heightMm"],
      [460, "depthMm"],
    ]);
    expect(read("1300x550x460mm (WxHxD)")).toEqual([
      [1300, "widthMm"],
      [550, "heightMm"],
      [460, "depthMm"],
    ]);
  });

  it("three numbers without a label don't say which is which", () => {
    expect(read("1300 x 550 x 460")).toEqual([
      [1300, null],
      [550, null],
      [460, null],
    ]);
  });

  it("'a 900mm vanity' is the width", () => {
    expect(read("Looking for a 900mm vanity in Ink Black, 600 high, 460 deep")).toEqual([
      [900, "widthMm"],
      [600, "heightMm"],
      [460, "depthMm"],
    ]);
    expect(read("a 1200 unit")).toEqual([[1200, "widthMm"]]);
  });

  it("reads units as written", () => {
    for (const quote of ["1300mm wide", "1300 mm wide", "130cm wide", "130 cm wide", "1.3m wide", "1.3 m wide", "1.3 metres wide", "1.3 meters wide"]) {
      expect(read(quote), quote).toEqual([[1300, "widthMm"]]);
    }
  });

  it("doesn't read part of a longer number, or a size that isn't whole millimetres", () => {
    expect(read("the wall is 13200mm")).toEqual([[13200, null]]);
    expect(read("1.35cm deep")).toEqual([]);
  });
});

describe("checkSizeSupport", () => {
  it("the reviewer's case: 550 high is never a width of 550", () => {
    expect(checkSizeSupport("widthMm", 550, ["Perfect, 550mm high and 460mm deep it is."])).toEqual({
      result: "other-measurement",
      problem: "The customer's words give 550 mm for the height, not the width.",
    });
    expect(result("heightMm", 600, "it's 600 wide and 500 high")).toBe("other-measurement");
  });

  it("supported when the number is given for this measurement", () => {
    expect(result("widthMm", 1300, "let's make it 1300mm wide and keep the double basins")).toBe("supported");
    expect(result("heightMm", 600, "600 high, 460 deep")).toBe("supported");
  });

  it("a number without its measurement can be approved by a person", () => {
    expect(checkSizeSupport("widthMm", 1300, ["1300 x 550 x 460"])).toEqual({
      result: "unlabelled",
      problem: "The customer's words give 1300 mm but don't say it's the width. Please check.",
    });
  });

  it("missing when the number isn't there", () => {
    expect(checkSizeSupport("heightMm", 550, ["Standard height and depth are fine"])).toEqual({
      result: "missing",
      problem: "The customer's words don't mention 550 mm for the height.",
    });
    expect(result("widthMm", 320, "the wall is actually 1320mm")).toBe("missing");
  });

  it("negation still blocks: 'not 1100'", () => {
    expect(checkSizeSupport("widthMm", 1100, ["not 1100mm, make it 1300mm wide"])).toEqual({
      result: "negated",
      problem: "The customer's words say no to 1100 mm for the width.",
    });
    expect(result("widthMm", 1300, "not 1100mm, make it 1300mm wide")).toBe("supported");
    expect(result("widthMm", 1100, "1100 wide was wrong", "definitely not 1100")).toBe("negated");
  });
});
