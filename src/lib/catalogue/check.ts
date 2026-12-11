/**
 * Catalogue check: does a value exist in our catalogue, and do the choices fit together?
 *
 * These functions never guess. A value that isn't in the catalogue ("gold taps") is
 * reported as a problem; it is never swapped for the nearest option.
 */

import type { ProductField } from "@/lib/spec/types";
import { normaliseText } from "@/lib/text/normalise";
import { catalogue as defaultCatalogue, type Catalogue, type CatalogueOption } from "./catalogue";

export type CheckResult =
  | { ok: true }
  | {
      ok: false;
      /** Plain-English explanation for staff. */
      problem: string;
      /** Nearby allowed values staff might suggest to the customer (never applied automatically). */
      candidates: number[];
    };

export type OptionField = "paintColour" | "stoneTop" | "basin" | "taps" | "waste" | "partner";

/** A catalogue option, with the extra rules some basins have. */
export type AnyOption = CatalogueOption & { min_width_mm?: number; taps_expected?: number };

const OPTION_LISTS: Record<OptionField, "paint_colours" | "stone_tops" | "basins" | "taps" | "wastes" | "partners"> = {
  paintColour: "paint_colours",
  stoneTop: "stone_tops",
  basin: "basins",
  taps: "taps",
  waste: "wastes",
  partner: "partners",
};

const OPTION_WORDS: Record<OptionField, string> = {
  paintColour: "paint colour",
  stoneTop: "stone top",
  basin: "basin",
  taps: "tap",
  waste: "waste",
  partner: "partner",
};

const OK: CheckResult = { ok: true };

/** Plain word for an option field, e.g. "paint colour". */
export function optionWord(field: OptionField): string {
  return OPTION_WORDS[field];
}

/** All catalogue options for a field, in catalogue order. */
export function optionsFor(
  field: OptionField,
  cat: Catalogue = defaultCatalogue,
): AnyOption[] {
  return cat[OPTION_LISTS[field]];
}

/** Finds a catalogue option by its exact name or code (ignoring case, spacing, dash and quote styles). */
export function findOption(
  field: OptionField,
  value: string,
  cat: Catalogue = defaultCatalogue,
): AnyOption | null {
  const wanted = normaliseText(value);
  if (wanted === "") return null;
  return (
    optionsFor(field, cat).find((o) => normaliseText(o.name) === wanted || normaliseText(o.code) === wanted) ?? null
  );
}

export function checkOption(field: OptionField, value: string, cat: Catalogue = defaultCatalogue): CheckResult {
  if (findOption(field, value, cat)) return OK;
  return {
    ok: false,
    problem: `"${value}" isn't a ${OPTION_WORDS[field]} in our catalogue.`,
    candidates: [],
  };
}

/** Returns a problem for each suggested candidate that isn't in the catalogue. */
export function checkCandidates(field: OptionField, candidates: string[], cat: Catalogue = defaultCatalogue): string[] {
  return candidates
    .filter((c) => !findOption(field, c, cat))
    .map((c) => `Suggested option "${c}" isn't a ${OPTION_WORDS[field]} in our catalogue.`);
}

export function checkWidth(mm: number, cat: Catalogue = defaultCatalogue): CheckResult {
  const { min, max, step } = cat.sizes.width_mm;
  if (!Number.isFinite(mm)) return { ok: false, problem: "Width isn't a number.", candidates: [] };
  if (mm < min) return { ok: false, problem: `Width ${mm} mm is below our minimum of ${min} mm.`, candidates: [min] };
  if (mm > max) return { ok: false, problem: `Width ${mm} mm is above our maximum of ${max} mm.`, candidates: [max] };
  if ((mm - min) % step !== 0) {
    const below = min + Math.floor((mm - min) / step) * step;
    return {
      ok: false,
      problem: `Width ${mm} mm isn't available: widths go up in steps of ${step} mm.`,
      candidates: [below, below + step],
    };
  }
  return OK;
}

export function checkHeight(mm: number, cat: Catalogue = defaultCatalogue): CheckResult {
  return checkFixedSize("Height", mm, cat.sizes.height_mm.options);
}

export function checkDepth(mm: number, cat: Catalogue = defaultCatalogue): CheckResult {
  return checkFixedSize("Depth", mm, cat.sizes.depth_mm.options);
}

function checkFixedSize(label: string, mm: number, options: number[]): CheckResult {
  if (options.includes(mm)) return OK;
  return {
    ok: false,
    problem: `${label} ${mm} mm isn't available. Choose from ${options.map((o) => `${o}`).join(", ")} mm.`,
    candidates: nearest(mm, options),
  };
}

/** The allowed value(s) closest to mm: one if it's outside the range, two if it's between options. */
function nearest(mm: number, options: number[]): number[] {
  const sorted = [...options].sort((a, b) => a - b);
  const below = sorted.filter((o) => o < mm).pop();
  const above = sorted.find((o) => o > mm);
  return [below, above].filter((o): o is number => o !== undefined);
}

/** The latest value of each product field, or null if not decided. */
export interface ProductValues {
  widthMm: number | null;
  heightMm: number | null;
  depthMm: number | null;
  paintColour: string | null;
  stoneTop: string | null;
  basin: string | null;
  taps: string | null;
  waste: string | null;
  /** How many taps. Missing or null means 1. */
  tapsQuantity?: number | null;
}

/**
 * Checks every product value against the catalogue, plus rules that involve more than
 * one field (e.g. double basins need a minimum width). Returns the problems for each
 * field; an empty list means the field passed. Undecided (null) fields have no problems
 * here: whether something is missing is decided by the status logic.
 */
export function checkProductValues(
  values: ProductValues,
  cat: Catalogue = defaultCatalogue,
): Record<ProductField, string[]> {
  const problems: Record<ProductField, string[]> = {
    widthMm: [],
    heightMm: [],
    depthMm: [],
    paintColour: [],
    stoneTop: [],
    basin: [],
    taps: [],
    waste: [],
  };
  const add = (field: ProductField, result: CheckResult) => {
    if (!result.ok) problems[field].push(result.problem);
  };

  if (values.widthMm !== null) add("widthMm", checkWidth(values.widthMm, cat));
  if (values.heightMm !== null) add("heightMm", checkHeight(values.heightMm, cat));
  if (values.depthMm !== null) add("depthMm", checkDepth(values.depthMm, cat));

  const optionFields = ["paintColour", "stoneTop", "basin", "taps", "waste"] as const;
  for (const field of optionFields) {
    const value = values[field];
    if (value !== null) add(field, checkOption(field, value, cat));
  }

  const rules = checkCrossFieldRules(values, cat);
  for (const field of Object.keys(rules) as ProductField[]) {
    problems[field].push(...(rules[field] ?? []));
  }

  return problems;
}

/** Rules that involve more than one field. Returns problems only for the fields involved. */
export function checkCrossFieldRules(
  values: ProductValues,
  cat: Catalogue = defaultCatalogue,
): Partial<Record<ProductField, string[]>> {
  const problems: Partial<Record<ProductField, string[]>> = {};

  // Rule: some basins need a minimum cabinet width.
  const basin = values.basin === null ? null : findOption("basin", values.basin, cat);
  if (basin?.min_width_mm !== undefined && values.widthMm !== null && values.widthMm < basin.min_width_mm) {
    const problem = `${basin.name} need a width of at least ${basin.min_width_mm} mm (this order is ${values.widthMm} mm).`;
    problems.basin = [problem];
    problems.widthMm = [problem];
  }

  return problems;
}

/**
 * Expectations involving more than one field (e.g. a double basin usually needs 2 taps).
 * Unlike checkCrossFieldRules, these aren't hard rules: a staff approval can clear them.
 * Returns problems only for the fields involved.
 */
export function checkCrossFieldExpectations(
  values: ProductValues,
  cat: Catalogue = defaultCatalogue,
): Partial<Record<ProductField, string[]>> {
  const problems: Partial<Record<ProductField, string[]>> = {};

  // Expectation: some basins need more than one tap. Checked only once basin and taps are chosen.
  const basin = values.basin === null ? null : findOption("basin", values.basin, cat);
  if (basin && values.taps !== null) {
    const expected = basin.taps_expected ?? 1;
    const quantity = values.tapsQuantity ?? 1;
    if (quantity !== expected) {
      const taps = (n: number) => `${n} ${n === 1 ? "tap" : "taps"}`;
      problems.taps = [
        `${basin.name} usually ${expected === 1 ? "has" : "have"} ${taps(expected)}, but this order has ${taps(quantity)}. ` +
          `Please check with the customer, or approve if ${taps(quantity)} is right.`,
      ];
    }
  }

  return problems;
}
