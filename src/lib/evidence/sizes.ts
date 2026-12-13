/**
 * Size check (Trust rules 1 and 2): the number must be in the customer's own words, for the
 * right measurement. "550mm high and 460mm deep" supports a height of 550, never a width.
 *
 * How a number in a customer quote is read:
 *   - Units as written: "1300mm", "1300", "130 cm", "1.3 m", "1.3 metres" are all 1300 mm.
 *   - Which measurement it is, in this order:
 *       1. a letter attached to the number: "1000w", "W1000", "550h", "460d";
 *       2. an explicit "W x H x D" label with three numbers: "W x H x D: 1300 x 550 x 460";
 *       3. the nearest measurement word within 3 words either side, in the same part of the
 *          sentence (wide/width, high/height/tall, deep/depth); on a tie, the word after wins;
 *       4. "a 900mm vanity" (number then vanity, unit or cabinet) is the width;
 *       5. otherwise the number doesn't say which measurement it is.
 *     A single letter on its own never counts ("I'd", "we'd" can leave a lone "d").
 *   - A negation just before the number ("not 1100") says no to it.
 *
 * Results for a size value:
 *   supported           the number, for this measurement
 *   unlabelled          the number, but not which measurement (a person can approve)
 *   other-measurement   the number only for another measurement (blocking)
 *   missing / negated   not in their words, or said no to (blocking)
 */

import { normaliseText } from "@/lib/text/normalise";
import { NEGATION_WINDOW, NEGATIONS } from "./support";

export type SizeField = "widthMm" | "heightMm" | "depthMm";

const SIZE_NAMES: Record<SizeField, string> = { widthMm: "width", heightMm: "height", depthMm: "depth" };

const LETTERS: Record<string, SizeField> = { w: "widthMm", h: "heightMm", d: "depthMm" };

const MEASUREMENT_WORDS: Record<string, SizeField> = {
  wide: "widthMm",
  width: "widthMm",
  high: "heightMm",
  height: "heightMm",
  tall: "heightMm",
  deep: "depthMm",
  depth: "depthMm",
};

const PRODUCT_WORDS = new Set(["vanity", "vanities", "unit", "units", "cabinet", "cabinets"]);

const UNIT_MM: [RegExp, number][] = [
  [/^(mm|millimetres?|millimeters?)$/, 1],
  [/^(cm|centimetres?|centimeters?)$/, 10],
  [/^(m|metres?|meters?)$/, 1000],
];

const WORD_WINDOW = 3;

type Token =
  | { kind: "number"; mm: number | null; letter: SizeField | null; index: number }
  | { kind: "word"; word: string; index: number };

/**
 * One number, with optional attached letter before ("W1000") or after ("1000w", "550h"),
 * and optional unit (with or without a space). Not part of a longer word or number, except
 * that an "x" may come just before it ("1300x550x460").
 */
const NUMBER =
  /(?<![a-wyz0-9.])([whd])?(\d+(?:\.\d+)?)(?:\s*(mm|millimetres?|millimeters?|cm|centimetres?|centimeters?|metres?|meters?|m)(?![a-z]))?([whd](?![a-z]))?(?![0-9])/y;
const WORD = /[a-z]+(?:'[a-z]+)*/y;

/** Parts of a sentence: split at commas, semicolons, colons, full stops (not decimal points) … */
function clauses(text: string): string[] {
  return normaliseText(text)
    .split(/[,;:!?()"]|\.(?!\d)|\s-\s/)
    .map((c) => c.trim())
    .filter(Boolean);
}

function toMm(amount: string, unit: string | undefined): number | null {
  const n = Number(amount);
  const factor = unit ? (UNIT_MM.find(([re]) => re.test(unit))?.[1] ?? null) : 1;
  if (factor === null) return null;
  const mm = Math.round(n * factor * 1000) / 1000;
  return Number.isInteger(mm) ? mm : null;
}

function tokens(clause: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < clause.length) {
    NUMBER.lastIndex = i;
    const n = NUMBER.exec(clause);
    if (n) {
      const [, before, amount, unit, after] = n;
      // A letter both before and after ("w1000h") is unclear: no letter.
      const letter = before && after ? null : (LETTERS[before ?? after ?? ""] ?? null);
      out.push({ kind: "number", mm: toMm(amount, unit), letter, index: out.length });
      i = NUMBER.lastIndex;
      continue;
    }
    WORD.lastIndex = i;
    const w = WORD.exec(clause);
    if (w) {
      out.push({ kind: "word", word: w[0], index: out.length });
      i = WORD.lastIndex;
      continue;
    }
    i++;
  }
  return out;
}

/** "W x H x D" (any spacing, × or x) in the quote. */
const WHD_LABEL = /(?<![a-z])w\s*[x×]\s*h\s*[x×]\s*d(?![a-z])/;

/** Numbers in "1300 x 550 x 460" form (in mm), in order, if the quote has one. */
function triple(quote: string): number[] | null {
  const n = String.raw`(\d+(?:\.\d+)?)\s*(mm|cm|m)?`;
  const m = new RegExp(`(?<![0-9.])${n}\\s*[x×]\\s*${n}\\s*[x×]\\s*${n}(?![0-9])`).exec(normaliseText(quote));
  if (!m) return null;
  const values = [toMm(m[1], m[2]), toMm(m[3], m[4]), toMm(m[5], m[6])];
  return values.every((v) => v !== null) ? (values as number[]) : null;
}

function negatedAt(clause: Token[], at: number): boolean {
  const before = clause.slice(Math.max(0, at - NEGATION_WINDOW), at).map((t) => (t.kind === "word" ? t.word : "#"));
  return NEGATIONS.some((neg) => before.some((_, i) => neg.every((w, j) => before[i + j] === w)));
}

/** Which measurement a number token is for, or null if the words don't say. */
function measurementOf(clause: Token[], at: number, fromLabel: SizeField | null): SizeField | null {
  const t = clause[at];
  if (t.kind === "number" && t.letter) return t.letter;
  if (fromLabel) return fromLabel;
  let best: { field: SizeField; distance: number; after: boolean } | null = null;
  for (const other of clause) {
    if (other.kind !== "word") continue;
    const field = MEASUREMENT_WORDS[other.word];
    const distance = Math.abs(other.index - at);
    if (!field || distance > WORD_WINDOW) continue;
    const after = other.index > at;
    if (!best || distance < best.distance || (distance === best.distance && after && !best.after)) best = { field, distance, after };
  }
  if (best) return best.field;
  const next = clause[at + 1];
  if (next?.kind === "word" && PRODUCT_WORDS.has(next.word)) return "widthMm";
  return null;
}

export interface SizeMention {
  mm: number;
  /** null: the words don't say which measurement. */
  field: SizeField | null;
  negated: boolean;
}

/** Every size the quote gives, with the measurement it's for. */
export function readSizes(quote: string): SizeMention[] {
  const labelled = WHD_LABEL.test(normaliseText(quote)) ? triple(quote) : null;
  const order: SizeField[] = ["widthMm", "heightMm", "depthMm"];
  const out: SizeMention[] = [];
  for (const text of clauses(quote)) {
    const clause = tokens(text);
    clause.forEach((t, at) => {
      if (t.kind !== "number" || t.mm === null) return;
      const labelIndex = labelled ? labelled.indexOf(t.mm) : -1;
      const fromLabel = labelIndex >= 0 ? order[labelIndex] : null;
      out.push({ mm: t.mm, field: measurementOf(clause, at, fromLabel), negated: negatedAt(clause, at) });
    });
  }
  return out;
}

export type SizeSupportResult = "supported" | "unlabelled" | "other-measurement" | "missing" | "negated";

export interface SizeSupport {
  result: SizeSupportResult;
  /** Plain-English reason, unless supported. */
  problem: string | null;
}

/** Does the customer's own wording give this size for this measurement? */
export function checkSizeSupport(field: SizeField, mm: number, customerQuotes: string[]): SizeSupport {
  const name = SIZE_NAMES[field];
  const mentions = customerQuotes.flatMap(readSizes).filter((m) => m.mm === mm && (m.field === field || m.field === null || m.negated));
  const all = customerQuotes.flatMap(readSizes).filter((m) => m.mm === mm);

  if (mentions.some((m) => m.negated && (m.field === field || m.field === null))) {
    return { result: "negated", problem: `The customer's words say no to ${mm} mm for the ${name}.` };
  }
  if (mentions.some((m) => m.field === field)) return { result: "supported", problem: null };
  if (mentions.some((m) => m.field === null)) {
    return { result: "unlabelled", problem: `The customer's words give ${mm} mm but don't say it's the ${name}. Please check.` };
  }
  const other = all.find((m) => m.field !== null && m.field !== field);
  if (other?.field) {
    return { result: "other-measurement", problem: `The customer's words give ${mm} mm for the ${SIZE_NAMES[other.field]}, not the ${name}.` };
  }
  return { result: "missing", problem: `The customer's words don't mention ${mm} mm for the ${name}.` };
}
