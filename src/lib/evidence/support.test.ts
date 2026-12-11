import { describe, expect, it } from "vitest";
import {
  checkNumberSupport,
  checkOptionSupport,
  checkQuantitySupport,
  containsPhrase,
  hintedOptions,
  phraseIsNegated,
  satisfiesMatchWords,
} from "./support";

describe("containsPhrase", () => {
  it("matches whole words only", () => {
    expect(containsPhrase("the dark green one", "green")).toBe(true);
    expect(containsPhrase("greenish", "green")).toBe(false);
  });

  it("treats hyphens as spaces", () => {
    expect(containsPhrase("the round sit on basin", "sit-on")).toBe(true);
    expect(containsPhrase("Round Sit-on Basin", "sit on")).toBe(true);
    expect(containsPhrase("wall–mounted please", "wall mounted")).toBe(true);
  });
});

describe("satisfiesMatchWords", () => {
  it("needs every entry, any alternative", () => {
    expect(satisfiesMatchWords(["round", "sit on|vessel"], ["a round vessel"])).toBe(true);
    expect(satisfiesMatchWords(["round", "sit on|vessel"], ["a round one"])).toBe(false);
  });

  it("allows the words to come from different quotes", () => {
    expect(satisfiesMatchWords(["wall mounted", "brass"], ["brushed brass", "wall-mounted please"])).toBe(true);
  });
});

describe("checkOptionSupport: paint colour", () => {
  const quote = ["colour wise the dark green one from your post"];

  it("Raj's 'the dark green one' does not confirm Lichen Green", () => {
    expect(checkOptionSupport("paintColour", "Lichen Green", quote)).toEqual({
      supported: false,
      problems: ["The customer's words don't say which paint colour they want: Lichen Green needs \"lichen\"."],
      candidates: ["Lichen Green", "Forest Green"],
    });
  });

  it("Raj's 'the dark green one' does not confirm Forest Green", () => {
    expect(checkOptionSupport("paintColour", "Forest Green", quote)).toMatchObject({
      supported: false,
      candidates: ["Lichen Green", "Forest Green"],
    });
  });

  it("'navy' alone does not confirm Slate Navy, but suggests it", () => {
    expect(checkOptionSupport("paintColour", "Slate Navy", ["the navy one"])).toMatchObject({
      supported: false,
      candidates: ["Slate Navy"],
    });
  });

  it("the colour's own name confirms it", () => {
    expect(checkOptionSupport("paintColour", "Heron Grey", ["painted in Heron Grey"]).supported).toBe(true);
    expect(checkOptionSupport("paintColour", "Lichen Green", ["lichen please"]).supported).toBe(true);
  });

  it("keeps the model's candidates only if they're in the catalogue", () => {
    expect(
      checkOptionSupport("paintColour", "Forest Green", quote, ["Racing Green", "Forest Green", "Lichen Green"]),
    ).toMatchObject({ candidates: ["Lichen Green", "Forest Green"] });
  });
});

describe("checkOptionSupport: basin", () => {
  it("Raj's 'the round sit on basin please' confirms Round Sit-on Basin", () => {
    expect(checkOptionSupport("basin", "Round Sit-on Basin", ["and the round sit on basin please"])).toEqual({
      supported: true,
      problems: [],
      candidates: [],
    });
  });

  it("accepts the synonyms", () => {
    expect(checkOptionSupport("basin", "Round Sit-on Basin", ["a round vessel basin"]).supported).toBe(true);
    expect(checkOptionSupport("basin", "Oval Undermount Basin", ["oval, under-counter"]).supported).toBe(true);
    expect(checkOptionSupport("basin", "Double Undermount Basins", ["we want two basins"]).supported).toBe(true);
  });

  it("'round' alone isn't enough", () => {
    expect(checkOptionSupport("basin", "Round Sit-on Basin", ["the round one"])).toMatchObject({
      supported: false,
      candidates: ["Round Sit-on Basin"],
    });
  });
});

describe("checkOptionSupport: taps", () => {
  const danielEmail = "Brushed brass sounds good for the taps – wall-mounted please.";

  it("Daniel's brushed brass + wall-mounted confirms Wall-mounted Mixer, Brushed Brass", () => {
    expect(checkOptionSupport("taps", "Wall-mounted Mixer, Brushed Brass", [danielEmail]).supported).toBe(true);
  });

  it("works when the two parts are in separate customer quotes", () => {
    expect(
      checkOptionSupport("taps", "Wall-mounted Mixer, Brushed Brass", [
        "Brushed brass sounds good for the taps",
        "wall-mounted please",
      ]).supported,
    ).toBe(true);
  });

  it("Daniel's 'gold taps' supports nothing", () => {
    expect(checkOptionSupport("taps", "gold taps", ["with gold taps if you do them?"])).toEqual({
      supported: false,
      problems: [],
      candidates: [],
    });
  });

  it("'wall' on its own is not a match word (Sophie's 'the wall is actually 1320mm')", () => {
    expect(
      checkOptionSupport("taps", "Wall-mounted Mixer, Chrome", ["Our builder says the wall is actually 1320mm", "chrome"])
        .supported,
    ).toBe(false);
  });

  it("Sophie's 'Deck Mixer, Brushed Brass x2' confirms the deck brass taps", () => {
    expect(
      checkOptionSupport("taps", "Deck Mixer, Brushed Brass", ["Taps: Deck Mixer, Brushed Brass x2."]).supported,
    ).toBe(true);
  });

  it("is not confirmed when the words fit two options", () => {
    expect(checkOptionSupport("taps", "Deck Mixer, Chrome", ["deck mounted, chrome or brass"])).toEqual({
      supported: false,
      problems: ["The customer's words could also mean Deck Mixer, Brushed Brass."],
      candidates: ["Deck Mixer, Chrome", "Deck Mixer, Brushed Brass"],
    });
  });

  it("accepts the synonyms", () => {
    expect(checkOptionSupport("taps", "Wall-mounted Mixer, Matt Black", ["wall hung, black"]).supported).toBe(true);
    expect(checkOptionSupport("taps", "Deck Mixer, Chrome", ["a chrome basin mixer"]).supported).toBe(true);
  });
});

describe("checkOptionSupport: waste and stone", () => {
  it("Emma's waste is confirmed", () => {
    expect(checkOptionSupport("waste", "Click-clack Waste, Chrome", ["the Click-clack Waste, Chrome to match"]).supported).toBe(true);
  });

  it("'pop up' and 'push button' count as click-clack", () => {
    expect(checkOptionSupport("waste", "Click-clack Waste, Brushed Brass", ["pop-up waste in brass"]).supported).toBe(true);
    expect(checkOptionSupport("waste", "Click-clack Waste, Matt Black", ["push button, black"]).supported).toBe(true);
  });

  it("Raj's Nero Marquina is confirmed", () => {
    expect(checkOptionSupport("stoneTop", "Nero Marquina Marble", ["my wife likes the Nero Marquina Marble"]).supported).toBe(true);
  });

  it("'marble' alone confirms nothing but lists the marbles", () => {
    expect(checkOptionSupport("stoneTop", "Carrara Marble", ["a marble top"])).toMatchObject({
      supported: false,
      candidates: ["Carrara Marble", "Nero Marquina Marble", "Arabescato Marble"],
    });
  });
});

describe("negation guard", () => {
  const sophieStone = "Arabescato Marble please instead of the quartz";

  it("Sophie's 'instead of the quartz' still supports Arabescato Marble", () => {
    expect(checkOptionSupport("stoneTop", "Arabescato Marble", [sophieStone])).toEqual({
      supported: true,
      problems: [],
      candidates: [],
    });
  });

  it("Sophie's 'instead of the quartz' never supports White Quartz", () => {
    const result = checkOptionSupport("stoneTop", "White Quartz", [sophieStone]);
    expect(result.supported).toBe(false);
    expect(result.problems).toEqual(["The customer's words say no to White Quartz (e.g. \"not\", \"instead of\")."]);
    expect(result.candidates).toEqual(["Arabescato Marble"]);
  });

  it("'anything but Heron Grey' doesn't confirm Heron Grey or suggest it", () => {
    const result = checkOptionSupport("paintColour", "Heron Grey", ["anything but Heron Grey"]);
    expect(result.supported).toBe(false);
    expect(result.candidates).not.toContain("Heron Grey");
  });

  it("'not the lichen, forest green please' supports Forest Green, not Lichen Green", () => {
    const quote = ["not the lichen, forest green please"];
    expect(checkOptionSupport("paintColour", "Forest Green", quote).supported).toBe(true);
    expect(checkOptionSupport("paintColour", "Lichen Green", quote)).toMatchObject({
      supported: false,
      candidates: ["Forest Green"],
    });
  });

  it("only looks three words back", () => {
    expect(phraseIsNegated("there is no rush at all Heron Grey please", "heron")).toBe(false);
    expect(phraseIsNegated("no rush, Heron Grey please", "heron")).toBe(false);
    expect(phraseIsNegated("no Heron Grey", "heron")).toBe(true);
    expect(phraseIsNegated("not the Heron Grey", "heron")).toBe(true);
  });

  it("handles don't with a curly or straight apostrophe, and 'rather than'", () => {
    expect(phraseIsNegated("we don’t want heron", "heron")).toBe(true);
    expect(phraseIsNegated("we don't want heron", "heron")).toBe(true);
    expect(phraseIsNegated("lichen rather than forest", "forest")).toBe(true);
    expect(phraseIsNegated("lichen rather than forest", "lichen")).toBe(false);
  });

  it("a negated match word blocks the whole option for that quote", () => {
    expect(checkOptionSupport("taps", "Wall-mounted Mixer, Brushed Brass", ["brass, but not wall-mounted"]).supported).toBe(false);
  });

  it("a quote that says no can't support, even if another mention is positive", () => {
    expect(checkOptionSupport("paintColour", "Heron Grey", ["not heron. actually heron is fine"]).supported).toBe(false);
  });

  it("works for sizes: 'not 1100' can't support 1100", () => {
    expect(checkNumberSupport("Width", 1100, ["not 1100mm, make it 1300mm"]).supported).toBe(false);
    expect(checkNumberSupport("Width", 1300, ["not 1100mm, make it 1300mm"]).supported).toBe(true);
  });
});

describe("hintedOptions", () => {
  it("ignores words every option shares", () => {
    expect(hintedOptions("basin", ["any basin is fine"])).toEqual([]);
  });
});

describe("checkNumberSupport", () => {
  it("passes when the number is in the customer's words", () => {
    expect(checkNumberSupport("Width", 1300, ["let's make it 1300mm wide"]).supported).toBe(true);
    expect(checkNumberSupport("Height", 600, ["600 high, 460 deep"]).supported).toBe(true);
  });

  it("doesn't match part of a longer number", () => {
    expect(checkNumberSupport("Width", 1300, ["the wall is actually 13200mm"]).supported).toBe(false);
    expect(checkNumberSupport("Width", 320, ["the wall is actually 1320mm"]).supported).toBe(false);
  });

  it("fails when the number isn't there", () => {
    expect(checkNumberSupport("Height", 550, ["Standard height and depth are fine"])).toEqual({
      supported: false,
      problems: ["The customer's words don't mention 550 for the height."],
      candidates: [],
    });
  });
});

describe("checkQuantitySupport (taps)", () => {
  it("1 is the default and needs no words", () => {
    expect(checkQuantitySupport(1, []).supported).toBe(true);
  });

  it("accepts Sophie's 'x2' and other ways of saying two", () => {
    for (const quote of ["Taps: Deck Mixer, Brushed Brass x2.", "2x deck mixers", "two taps please", "a pair of deck mixers", "taps x 2"]) {
      expect(checkQuantitySupport(2, [quote]).supported, quote).toBe(true);
    }
  });

  it("rejects a quantity the customer didn't mention", () => {
    expect(checkQuantitySupport(2, ["Taps: Deck Mixer, Brushed Brass."])).toEqual({
      supported: false,
      problems: ["The customer's words don't say they want 2 taps."],
      candidates: [],
    });
    expect(checkQuantitySupport(3, ["Brushed Brass x2"]).supported).toBe(false);
  });

  it("doesn't count a number inside a longer number", () => {
    expect(checkQuantitySupport(2, ["1200mm wide"]).supported).toBe(false);
  });

  it("rejects a quantity the customer said no to", () => {
    expect(checkQuantitySupport(2, ["not two taps, just one mixer"]).problems).toEqual([
      "The customer's words say no to 2 taps.",
    ]);
  });
});
