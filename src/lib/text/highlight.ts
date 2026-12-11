/**
 * Finds where a quote sits in a message, so the page can highlight exactly those words.
 *
 * Uses the same rules as the evidence check (normaliseText): case, runs of whitespace,
 * dash and quote-mark styles are ignored. So any quote that passed the evidence check
 * can be found, even across a line break or with an en dash.
 */

import { normaliseText } from "./normalise";

const DASH = /[‐‑‒–—―−]/;
const SINGLE_QUOTE = /[‘’‚‛′]/;
const DOUBLE_QUOTE = /[“”„‟″]/;

/**
 * The normalised text, plus for each of its characters the position of the character
 * in the original text it came from. Gives exactly the same text as normaliseText.
 */
export function normaliseWithPositions(text: string): { text: string; positions: number[] } {
  const chars: string[] = [];
  const positions: number[] = [];
  let spaceAt = -1;

  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    if (/\s/.test(ch)) {
      // Runs of whitespace become one space; leading and trailing whitespace is dropped.
      if (chars.length > 0 && spaceAt < 0) spaceAt = i;
      continue;
    }
    if (spaceAt >= 0) {
      chars.push(" ");
      positions.push(spaceAt);
      spaceAt = -1;
    }
    if (DASH.test(ch)) ch = "-";
    else if (SINGLE_QUOTE.test(ch)) ch = "'";
    else if (DOUBLE_QUOTE.test(ch)) ch = '"';
    for (const c of ch.toLowerCase()) {
      chars.push(c);
      positions.push(i);
    }
  }
  return { text: chars.join(""), positions };
}

export interface TextRange {
  /** Position of the first character, in the original text. */
  start: number;
  /** Position just after the last character, in the original text. */
  end: number;
}

/** Every place the quote appears in the text, in order. Empty if it doesn't appear. */
export function findQuoteRanges(text: string, quote: string): TextRange[] {
  const q = normaliseText(quote);
  if (q === "") return [];
  const { text: normalised, positions } = normaliseWithPositions(text);
  const ranges: TextRange[] = [];
  for (let at = normalised.indexOf(q); at >= 0; at = normalised.indexOf(q, at + q.length)) {
    ranges.push({ start: positions[at], end: positions[at + q.length - 1] + 1 });
  }
  return ranges;
}

export type HighlightKind = "current" | "earlier";

export interface Highlight extends TextRange {
  kind: HighlightKind;
}

export interface TextSegment {
  text: string;
  /** Set if this part is highlighted. */
  kind?: HighlightKind;
}

/**
 * Splits text into plain and highlighted parts. Where highlights overlap, they're joined;
 * a part that's in both the current and an earlier choice counts as current.
 */
export function splitIntoSegments(text: string, highlights: Highlight[]): TextSegment[] {
  const kinds: (HighlightKind | undefined)[] = new Array(text.length).fill(undefined);
  for (const h of highlights) {
    for (let i = Math.max(0, h.start); i < Math.min(text.length, h.end); i++) {
      if (kinds[i] !== "current") kinds[i] = h.kind;
    }
  }
  const segments: TextSegment[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = segments[segments.length - 1];
    if (last && last.kind === kinds[i]) last.text += text[i];
    else segments.push(kinds[i] ? { text: text[i], kind: kinds[i] } : { text: text[i] });
  }
  return segments;
}
