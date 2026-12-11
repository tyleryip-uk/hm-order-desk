import { describe, expect, it } from "vitest";
import { sampleConversation } from "@/test/samples";
import { findQuoteRanges, normaliseWithPositions, splitIntoSegments } from "./highlight";
import { normaliseText } from "./normalise";

const textAt = (text: string, r: { start: number; end: number }) => text.slice(r.start, r.end);

describe("normaliseWithPositions", () => {
  it("gives exactly the same text as normaliseText, for every sample message", () => {
    for (const name of ["emma", "raj", "sophie", "daniel"] as const) {
      for (const m of sampleConversation(name).messages) {
        expect(normaliseWithPositions(m.text).text, `${name} ${m.id}`).toBe(normaliseText(m.text));
      }
    }
  });

  it("handles leading, trailing and repeated whitespace", () => {
    const text = "  Hello \n\t World\u00a0 ";
    expect(normaliseWithPositions(text).text).toBe("hello world");
    expect(normaliseText(text)).toBe("hello world");
  });
});

describe("findQuoteRanges", () => {
  it("finds a quote with an en dash where the quote has a hyphen (Emma's taps)", () => {
    const m3 = sampleConversation("emma").messages[2];
    const ranges = findQuoteRanges(m3.text, "Wall-mounted Mixer, Chrome - our plumber");
    expect(ranges).toHaveLength(1);
    expect(textAt(m3.text, ranges[0])).toBe("Wall-mounted Mixer, Chrome – our plumber");
  });

  it("finds a quote across a line break and ignores case", () => {
    const text = "Width 1100mm please,\nand  550mm HIGH.";
    const [range] = findQuoteRanges(text, "please, and 550mm high");
    expect(textAt(text, range)).toBe("please,\nand  550mm HIGH");
  });

  it("treats curly quote marks like straight ones", () => {
    const text = "We’d like it painted in Heron Grey";
    expect(textAt(text, findQuoteRanges(text, "We'd like it")[0])).toBe("We’d like it");
  });

  it("finds every place the quote appears", () => {
    expect(findQuoteRanges("brass taps and brass waste", "brass")).toEqual([
      { start: 0, end: 5 },
      { start: 15, end: 20 },
    ]);
  });

  it("finds nothing for a paraphrase or an empty quote", () => {
    expect(findQuoteRanges("We'd like it painted in Heron Grey", "We would like Heron Grey")).toEqual([]);
    expect(findQuoteRanges("anything", "   ")).toEqual([]);
  });
});

describe("splitIntoSegments", () => {
  it("splits text into plain and highlighted parts", () => {
    expect(splitIntoSegments("Width 1100mm, now 1300mm", [
      { start: 6, end: 12, kind: "earlier" },
      { start: 18, end: 24, kind: "current" },
    ])).toEqual([
      { text: "Width " },
      { text: "1100mm", kind: "earlier" },
      { text: ", now " },
      { text: "1300mm", kind: "current" },
    ]);
  });

  it("joins overlapping highlights; current wins over earlier", () => {
    expect(splitIntoSegments("abcdef", [
      { start: 0, end: 4, kind: "earlier" },
      { start: 2, end: 6, kind: "current" },
    ])).toEqual([
      { text: "ab", kind: "earlier" },
      { text: "cdef", kind: "current" },
    ]);
  });

  it("with no highlights, gives the text unchanged", () => {
    expect(splitIntoSegments("plain", [])).toEqual([{ text: "plain" }]);
  });
});
