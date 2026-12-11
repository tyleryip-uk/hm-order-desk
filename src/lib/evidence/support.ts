/**
 * Support check (Trust rule 2): the customer's own words must actually pick out the
 * chosen value, not just mention something like it.
 *
 * Each catalogue option lists its match_words. All of them must appear (whole words) in
 * the field's customer quotes. "|" separates alternatives. Hyphens count as spaces, so
 * "sit on" matches "sit-on". Staff quotes never count here.
 *
 * Negation guard: if "not", "no", "don't", "anything but", "instead of" or "rather than"
 * appears within the three words before one of an option's match words (in the same part
 * of the sentence, i.e. not across a comma or full stop), that quote can't support that
 * option, and the option is never suggested as a candidate.
 *
 * If the words are missing, or they also fit another option, the value isn't supported
 * and we list the options the customer might mean. We never pick one for them.
 */

import { catalogue as defaultCatalogue, type Catalogue, type CatalogueOption } from "@/lib/catalogue/catalogue";
import { findOption, optionWord, optionsFor, type OptionField } from "@/lib/catalogue/check";
import { normaliseText } from "@/lib/text/normalise";

export interface SupportResult {
  supported: boolean;
  problems: string[];
  /** Catalogue names the customer might mean (only when not supported). */
  candidates: string[];
}

const NEGATIONS: string[][] = [
  ["not"],
  ["no"],
  ["don't"],
  ["dont"],
  ["anything", "but"],
  ["instead", "of"],
  ["rather", "than"],
];
const NEGATION_WINDOW = 3;

/** Splits text into parts of a sentence (at commas, full stops, spaced dashes …), each a list of words. */
function clauses(text: string): string[][] {
  return normaliseText(text)
    .split(/[,.;:!?()"]|\s-\s/)
    .map(words)
    .filter((c) => c.length > 0);
}

/** Lower-case words; hyphens split words, apostrophes inside a word are kept ("don't"). */
function words(text: string): string[] {
  return (normaliseText(text).match(/[a-z0-9']+/g) ?? [])
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

/** Positions where the phrase's words appear in a row in the clause. */
function occurrences(clause: string[], phrase: string[]): number[] {
  const found: number[] = [];
  for (let i = 0; i + phrase.length <= clause.length; i++) {
    if (phrase.every((w, j) => clause[i + j] === w)) found.push(i);
  }
  return found;
}

/** True if a negation phrase sits in the three words before position `at`. */
function negatedAt(clause: string[], at: number): boolean {
  const window = clause.slice(Math.max(0, at - NEGATION_WINDOW), at);
  return NEGATIONS.some((neg) => occurrences(window, neg).length > 0);
}

/** True if the phrase appears as whole words in the text. */
export function containsPhrase(text: string, phrase: string): boolean {
  const p = words(phrase);
  return p.length > 0 && clauses(text).some((c) => occurrences(c, p).length > 0);
}

/** True if the phrase appears in the text with a negation just before it. */
export function phraseIsNegated(text: string, phrase: string): boolean {
  const p = words(phrase);
  return p.length > 0 && clauses(text).some((c) => occurrences(c, p).some((at) => negatedAt(c, at)));
}

function alternativesOf(matchWords: string[]): string[] {
  return matchWords.flatMap((entry) => entry.split("|"));
}

/** True if the quote negates any of the option's match words. */
export function quoteNegatesOption(quote: string, matchWords: string[]): boolean {
  return alternativesOf(matchWords).some((alt) => phraseIsNegated(quote, alt));
}

/** True if every match word (any one of its "|" alternatives) appears in at least one quote. */
export function satisfiesMatchWords(matchWords: string[], quotes: string[]): boolean {
  return matchWords.every((entry) =>
    entry.split("|").some((alternative) => quotes.some((q) => containsPhrase(q, alternative))),
  );
}

/** True if the option's match words are all in quotes that don't negate it. */
function optionSupportedBy(option: CatalogueOption, quotes: string[]): boolean {
  const usable = quotes.filter((q) => !quoteNegatesOption(q, option.match_words));
  return satisfiesMatchWords(option.match_words, usable);
}

function optionNegatedBy(option: CatalogueOption, quotes: string[]): boolean {
  return quotes.some((q) => quoteNegatesOption(q, option.match_words));
}

function describeWord(entry: string): string {
  return entry
    .split("|")
    .map((a) => `"${a}"`)
    .join(" or ");
}

/**
 * Options the customer's words hint at: any option sharing a name word or match word with
 * the quotes, ignoring words every option in the list has (like "Basin" or "Mixer").
 */
export function hintedOptions(field: OptionField, quotes: string[], cat: Catalogue = defaultCatalogue): string[] {
  const options = optionsFor(field, cat);
  // "basin" and "basins" count as the same word here.
  const sameWord = (a: string, b: string) => a === b || `${a}s` === b || `${b}s` === a;
  const hasWord = (list: string[], w: string) => list.some((x) => sameWord(x, w));
  const sharedByAll = words(options[0].name).filter((w) => options.every((o) => hasWord(words(o.name), w)));

  return options
    .filter((o) => {
      const nameWords = words(o.name).filter((w) => !hasWord(sharedByAll, w));
      return [...nameWords, ...alternativesOf(o.match_words)].some((w) => quotes.some((q) => containsPhrase(q, w)));
    })
    .map((o) => o.name);
}

/**
 * Candidates for a field: options the customer's words fully fit, or (if none) options they
 * hint at, plus the model's suggestions that are in the catalogue. Options the customer
 * said no to are never included. Returned in catalogue order.
 */
export function suggestCandidates(
  field: OptionField,
  customerQuotes: string[],
  modelCandidates: string[] = [],
  extra: string[] = [],
  cat: Catalogue = defaultCatalogue,
): string[] {
  const options = optionsFor(field, cat);
  const fullyMatched = options.filter((o) => optionSupportedBy(o, customerQuotes)).map((o) => o.name);
  const suggested = fullyMatched.length > 0 ? fullyMatched : hintedOptions(field, customerQuotes, cat);
  const fromModel = modelCandidates.flatMap((c) => findOption(field, c, cat)?.name ?? []);
  const pool = [...suggested, ...fromModel, ...extra];
  return options.filter((o) => pool.includes(o.name) && !optionNegatedBy(o, customerQuotes)).map((o) => o.name);
}

export function checkOptionSupport(
  field: OptionField,
  value: string,
  customerQuotes: string[],
  modelCandidates: string[] = [],
  cat: Catalogue = defaultCatalogue,
): SupportResult {
  const chosen = findOption(field, value, cat);
  if (!chosen) {
    // Not in the catalogue: the catalogue check explains why. Just offer what the words hint at.
    return { supported: false, problems: [], candidates: suggestCandidates(field, customerQuotes, modelCandidates, [], cat) };
  }

  if (optionNegatedBy(chosen, customerQuotes)) {
    return {
      supported: false,
      problems: [`The customer's words say no to ${chosen.name} (e.g. "not", "instead of").`],
      candidates: suggestCandidates(field, customerQuotes, modelCandidates, [], cat),
    };
  }

  const missing = chosen.match_words.filter((entry) => !satisfiesMatchWords([entry], customerQuotes));
  if (missing.length > 0) {
    return {
      supported: false,
      problems: [
        `The customer's words don't say which ${optionWord(field)} they want: ${chosen.name} needs ${missing
          .map(describeWord)
          .join(" and ")}.`,
      ],
      candidates: suggestCandidates(field, customerQuotes, modelCandidates, [chosen.name], cat),
    };
  }

  const others = optionsFor(field, cat)
    .filter((o) => o.name !== chosen.name && optionSupportedBy(o, customerQuotes))
    .map((o) => o.name);
  if (others.length > 0) {
    return {
      supported: false,
      problems: [`The customer's words could also mean ${others.join(" or ")}.`],
      candidates: suggestCandidates(field, customerQuotes, modelCandidates, [], cat),
    };
  }

  return { supported: true, problems: [], candidates: [] };
}

/**
 * A size is supported if the number appears in the customer's words (e.g. "1300mm wide" for
 * 1300) and no customer quote says no to it ("not 1100").
 */
export function checkNumberSupport(label: string, value: number, customerQuotes: string[]): SupportResult {
  const isValue = (w: string) => /^\d+/.exec(w)?.[0] === String(value);
  const positions = (q: string) =>
    clauses(q).flatMap((c) => c.flatMap((w, at) => (isValue(w) ? [{ c, at }] : [])));

  const negated = customerQuotes.some((q) => positions(q).some(({ c, at }) => negatedAt(c, at)));
  if (negated) {
    return {
      supported: false,
      problems: [`The customer's words say no to ${value} for the ${label.toLowerCase()}.`],
      candidates: [],
    };
  }
  if (customerQuotes.some((q) => positions(q).length > 0)) return { supported: true, problems: [], candidates: [] };
  return {
    supported: false,
    problems: [`The customer's words don't mention ${value} for the ${label.toLowerCase()}.`],
    candidates: [],
  };
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six"];

/**
 * A taps quantity of 1 is the default and needs no words. Any other quantity must appear in
 * the customer's words: "x2", "2x", "2", "two", or "pair" for 2. No customer quote may say
 * no to it ("not two").
 */
export function checkQuantitySupport(quantity: number, customerQuotes: string[]): SupportResult {
  if (quantity === 1) return { supported: true, problems: [], candidates: [] };

  const n = String(quantity);
  const isQuantity = (clause: string[], at: number) => {
    const w = clause[at];
    if (w === n || w === `x${n}` || w === `${n}x` || w === NUMBER_WORDS[quantity]) return true;
    if (w === "pair" && quantity === 2) return true;
    return false;
  };
  const positions = (q: string) => clauses(q).flatMap((c) => c.flatMap((_, at) => (isQuantity(c, at) ? [{ c, at }] : [])));

  if (customerQuotes.some((q) => positions(q).some(({ c, at }) => negatedAt(c, at)))) {
    return { supported: false, problems: [`The customer's words say no to ${quantity} taps.`], candidates: [] };
  }
  if (customerQuotes.some((q) => positions(q).length > 0)) return { supported: true, problems: [], candidates: [] };
  return {
    supported: false,
    problems: [`The customer's words don't say they want ${quantity} taps.`],
    candidates: [],
  };
}
