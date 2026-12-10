import { describe, expect, it } from "vitest";
import { normaliseText } from "./normalise";

describe("normaliseText", () => {
  it("ignores case", () => {
    expect(normaliseText("Heron GREY")).toBe("heron grey");
  });

  it("collapses whitespace, line breaks and non-breaking spaces", () => {
    expect(normaliseText("  Carrara\n\tMarble  top  ")).toBe("carrara marble top");
  });

  it("treats en dash, em dash and minus sign as a hyphen", () => {
    expect(normaliseText("Chrome – our")).toBe("chrome - our");
    expect(normaliseText("Chrome — our")).toBe("chrome - our");
    expect(normaliseText("4−6 weeks")).toBe("4-6 weeks");
  });

  it("treats curly quotes as straight quotes", () => {
    expect(normaliseText("We’d like")).toBe("we'd like");
    expect(normaliseText("“the dark green one”")).toBe('"the dark green one"');
  });

  it("does not change words or other punctuation", () => {
    expect(normaliseText("Heron Grey.")).not.toBe(normaliseText("Heron Grey"));
    expect(normaliseText("colour")).not.toBe(normaliseText("color"));
  });
});
