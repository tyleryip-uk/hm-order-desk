import { describe, expect, it } from "vitest";
import { satisfiesMatchWords } from "@/lib/evidence/support";
import { loadCatalogue } from "./catalogue";
import {
  checkCandidates,
  checkCrossFieldExpectations,
  checkDepth,
  checkHeight,
  checkOption,
  checkProductValues,
  checkWidth,
  findOption,
  optionsFor,
  type ProductValues,
} from "./check";

const noProblems = {
  widthMm: [],
  heightMm: [],
  depthMm: [],
  paintColour: [],
  stoneTop: [],
  basin: [],
  taps: [],
  waste: [],
};

const emma: ProductValues = {
  widthMm: 1000,
  heightMm: 550,
  depthMm: 460,
  paintColour: "Heron Grey",
  stoneTop: "Carrara Marble",
  basin: "Oval Undermount Basin",
  taps: "Wall-mounted Mixer, Chrome",
  waste: "Click-clack Waste, Chrome",
};

describe("catalogue file", () => {
  it("loads and has the expected options", () => {
    const cat = loadCatalogue();
    expect(cat.paint_colours).toHaveLength(7);
    expect(cat.basins.find((b) => b.code === "BA-DOUBLE-UNDER")?.min_width_mm).toBe(1200);
  });

  it("rejects a broken catalogue file", () => {
    expect(() => loadCatalogue({ sizes: {} })).toThrow();
  });
});

describe("catalogue match words", () => {
  const fields = ["paintColour", "stoneTop", "basin", "taps", "waste", "partner"] as const;
  const GENERIC = ["wall", "marble", "green", "grey", "navy", "white", "black", "pink", "basin", "mixer", "waste", "tap", "taps"];

  it("never uses 'wall' or 'marble' as a match word", () => {
    for (const field of fields) {
      for (const option of optionsFor(field)) {
        const alternatives = option.match_words.flatMap((w) => w.split("|").map((a) => a.trim().toLowerCase()));
        expect(alternatives).not.toContain("wall");
        expect(alternatives).not.toContain("marble");
      }
    }
  });

  it("every option needs at least one word that isn't generic", () => {
    for (const field of fields) {
      for (const option of optionsFor(field)) {
        const specific = option.match_words.some((w) =>
          w.split("|").every((a) => !GENERIC.includes(a.trim().toLowerCase())),
        );
        expect(specific, `${option.name} relies only on generic words`).toBe(true);
      }
    }
  });

  it("every option's own name satisfies its match words", () => {
    for (const field of fields) {
      for (const option of optionsFor(field)) {
        expect(satisfiesMatchWords(option.match_words, [option.name]), option.name).toBe(true);
      }
    }
  });

  it("no option's name satisfies another option's match words (the words tell options apart)", () => {
    for (const field of fields) {
      const options = optionsFor(field);
      for (const a of options) {
        for (const b of options) {
          if (a === b) continue;
          expect(satisfiesMatchWords(a.match_words, [b.name]), `"${b.name}" would confirm ${a.name}`).toBe(false);
        }
      }
    }
  });
});

describe("checkWidth: 500–1800 mm in steps of 50", () => {
  it.each([500, 700, 1000, 1300, 1800])("allows %i mm", (mm) => {
    expect(checkWidth(mm).ok).toBe(true);
  });

  it("rejects a width below the minimum and suggests the minimum", () => {
    expect(checkWidth(450)).toEqual({ ok: false, problem: expect.stringMatching(/minimum of 500/), candidates: [500] });
  });

  it("rejects a width above the maximum and suggests the maximum", () => {
    expect(checkWidth(1850)).toMatchObject({ ok: false, candidates: [1800] });
  });

  it("rejects a width between steps and suggests the widths either side", () => {
    expect(checkWidth(1320)).toMatchObject({ ok: false, candidates: [1300, 1350] });
    expect(checkWidth(1000.5)).toMatchObject({ ok: false });
  });

  it("rejects something that isn't a number", () => {
    expect(checkWidth(Number.NaN).ok).toBe(false);
  });
});

describe("checkHeight and checkDepth: fixed options", () => {
  it.each([450, 500, 550, 600])("allows height %i mm", (mm) => {
    expect(checkHeight(mm).ok).toBe(true);
  });

  it.each([400, 460, 520])("allows depth %i mm", (mm) => {
    expect(checkDepth(mm).ok).toBe(true);
  });

  it("rejects a height between options and suggests the nearest", () => {
    expect(checkHeight(520)).toMatchObject({ ok: false, candidates: [500, 550] });
  });

  it("rejects a depth outside the options and suggests the nearest", () => {
    expect(checkDepth(600)).toMatchObject({ ok: false, candidates: [520] });
    expect(checkDepth(300)).toMatchObject({ ok: false, candidates: [400] });
  });
});

describe("findOption and checkOption", () => {
  it("matches the exact catalogue name, ignoring case and spacing", () => {
    expect(findOption("paintColour", "heron  grey")?.code).toBe("PC-HERON");
  });

  it("matches a catalogue code", () => {
    expect(findOption("taps", "TP-WALL-BRASS")?.name).toBe("Wall-mounted Mixer, Brushed Brass");
  });

  it("treats an en dash like a hyphen", () => {
    expect(findOption("taps", "Wall–mounted Mixer, Chrome")?.code).toBe("TP-WALL-CHROME");
  });

  it("never guesses: 'gold taps' is not in the catalogue", () => {
    expect(findOption("taps", "gold taps")).toBeNull();
    expect(checkOption("taps", "gold taps")).toEqual({
      ok: false,
      problem: "\"gold taps\" isn't a tap in our catalogue.",
      candidates: [],
    });
  });

  it("never guesses: 'dark green' is not a paint colour", () => {
    expect(checkOption("paintColour", "dark green").ok).toBe(false);
  });

  it("never matches part of a name", () => {
    expect(findOption("paintColour", "Green")).toBeNull();
    expect(findOption("taps", "Brushed Brass")).toBeNull();
  });

  it("rejects an empty value", () => {
    expect(findOption("waste", "   ")).toBeNull();
  });

  it("finds partners", () => {
    expect(findOption("partner", "Hart Interiors")?.code).toBe("PT-HART");
  });
});

describe("checkCandidates", () => {
  it("accepts candidates that are in the catalogue", () => {
    expect(checkCandidates("paintColour", ["Lichen Green", "Forest Green"])).toEqual([]);
  });

  it("flags candidates that aren't", () => {
    expect(checkCandidates("paintColour", ["Forest Green", "Racing Green"])).toEqual([
      "Suggested option \"Racing Green\" isn't a paint colour in our catalogue.",
    ]);
  });
});

describe("checkProductValues", () => {
  it("Emma's full spec has no problems", () => {
    expect(checkProductValues(emma)).toEqual(noProblems);
  });

  it("undecided fields have no catalogue problems", () => {
    expect(checkProductValues({ ...emma, taps: null, waste: null, widthMm: null })).toEqual(noProblems);
  });

  it("reports each value that isn't in the catalogue against its own field", () => {
    const problems = checkProductValues({ ...emma, heightMm: 520, taps: "gold taps" });
    expect(problems.heightMm).toHaveLength(1);
    expect(problems.taps).toEqual(["\"gold taps\" isn't a tap in our catalogue."]);
    expect(problems.paintColour).toEqual([]);
  });

  describe("double basins need at least 1200 mm (Sophie)", () => {
    const sophie: ProductValues = {
      widthMm: 1300,
      heightMm: 550,
      depthMm: 520,
      paintColour: "Slate Navy",
      stoneTop: "Arabescato Marble",
      basin: "Double Undermount Basins",
      taps: "Deck Mixer, Brushed Brass",
      waste: "Click-clack Waste, Brushed Brass",
    };

    it("passes at the new width of 1300 mm", () => {
      expect(checkProductValues(sophie)).toEqual(noProblems);
    });

    it("fails at the earlier width of 1100 mm, flagged on both width and basin", () => {
      const problems = checkProductValues({ ...sophie, widthMm: 1100 });
      const message = "Double Undermount Basins need a width of at least 1200 mm (this order is 1100 mm).";
      expect(problems.basin).toEqual([message]);
      expect(problems.widthMm).toEqual([message]);
    });

    it("passes at exactly 1200 mm", () => {
      expect(checkProductValues({ ...sophie, widthMm: 1200 })).toEqual(noProblems);
    });

    it("doesn't apply to single basins", () => {
      expect(checkProductValues({ ...sophie, widthMm: 700, basin: "Round Sit-on Basin" })).toEqual(noProblems);
    });

    it("isn't checked while the width is undecided", () => {
      expect(checkProductValues({ ...sophie, widthMm: null })).toEqual(noProblems);
    });
  });
});

describe("checkCrossFieldExpectations: taps per basin", () => {
  const sophie: ProductValues = {
    widthMm: 1300,
    heightMm: 550,
    depthMm: 520,
    paintColour: "Slate Navy",
    stoneTop: "Arabescato Marble",
    basin: "Double Undermount Basins",
    taps: "Deck Mixer, Brushed Brass",
    waste: "Click-clack Waste, Brushed Brass",
  };

  it("the double basin expects 2 taps (taps_expected in the catalogue)", () => {
    expect(findOption("basin", "Double Undermount Basins")?.taps_expected).toBe(2);
    expect(checkCrossFieldExpectations({ ...sophie, tapsQuantity: 2 })).toEqual({});
  });

  it("flags only the taps when the quantity doesn't match", () => {
    expect(checkCrossFieldExpectations(sophie)).toEqual({
      taps: [
        "Double Undermount Basins usually have 2 taps, but this order has 1 tap. Please check with the customer, or approve if 1 tap is right.",
      ],
    });
  });

  it("other basins expect 1 tap", () => {
    expect(checkCrossFieldExpectations(emma)).toEqual({});
    expect(checkCrossFieldExpectations({ ...emma, tapsQuantity: 2 }).taps).toHaveLength(1);
  });

  it("isn't checked until both basin and taps are chosen", () => {
    expect(checkCrossFieldExpectations({ ...sophie, taps: null })).toEqual({});
    expect(checkCrossFieldExpectations({ ...sophie, basin: null })).toEqual({});
  });

  it("rejects a catalogue with a nonsense taps_expected", () => {
    const broken = structuredClone(loadCatalogue());
    (broken.basins[0] as { taps_expected?: number }).taps_expected = 0;
    expect(() => loadCatalogue(broken)).toThrow();
  });
});

describe("catalogue finishes", () => {
  it("every tap and waste has a finish, and the Brushed Brass taps have a Brushed Brass waste", () => {
    const cat = loadCatalogue();
    expect(cat.taps.find((t) => t.name === "Wall-mounted Mixer, Brushed Brass")?.finish).toBe("Brushed Brass");
    expect(cat.wastes.filter((w) => w.finish === "Brushed Brass").map((w) => w.name)).toEqual(["Click-clack Waste, Brushed Brass"]);
  });

  it("rejects a tap or waste without a finish", () => {
    for (const list of ["taps", "wastes"] as const) {
      const broken = structuredClone(loadCatalogue());
      delete (broken[list][0] as { finish?: string }).finish;
      expect(() => loadCatalogue(broken)).toThrow();
    }
  });
});
