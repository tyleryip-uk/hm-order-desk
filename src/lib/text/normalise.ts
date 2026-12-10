/**
 * Text normalisation used when comparing a quote with the customer's messages,
 * and when matching a value against catalogue names.
 *
 * Exactly these differences are ignored (see Trust rule 1 in CLAUDE.md):
 *   1. Upper vs lower case.
 *   2. Runs of whitespace (spaces, tabs, line breaks, non-breaking spaces):
 *      treated as a single space; leading and trailing whitespace is dropped.
 *   3. Dash variants: en dash, em dash, figure dash, minus sign and Unicode
 *      hyphens are treated as a plain hyphen "-".
 *   4. Quote-mark variants: curly single quotes and primes are treated as "'",
 *      curly double quotes and double primes are treated as '"'.
 *
 * Nothing else is changed: the words, numbers and other punctuation must match.
 */

const DASHES = /[‐‑‒–—―−]/g;
const SINGLE_QUOTES = /[‘’‚‛′]/g;
const DOUBLE_QUOTES = /[“”„‟″]/g;
const WHITESPACE = /\s+/g; // \s includes non-breaking spaces in JavaScript

export function normaliseText(text: string): string {
  return text
    .replace(DASHES, "-")
    .replace(SINGLE_QUOTES, "'")
    .replace(DOUBLE_QUOTES, '"')
    .replace(WHITESPACE, " ")
    .trim()
    .toLowerCase();
}
