/**
 * Support check (Trust rule 2): the customer's own words must actually pick out the
 * chosen value, not just mention something like it.
 *
 * Each catalogue option lists its match_words. All of them must appear (whole words) in
 * the field's customer quotes. "|" separates alternatives. Hyphens count as spaces, so
 * "sit on" matches "sit-on". Staff quotes never count here.
 *
 * If the words are missing, or they also fit another option, the value isn't supported
 * and we list the options the customer might mean. We never pick one for them.
 */

import { catalogue as defaultCatalogue, type Catalogue } from "@/lib/catalogue/catalogue";
import { findOption, optionWord, optionsFor, type OptionField } from "@/lib/catalogue/check";
import { normaliseText } from "@/lib/text/normalise";

export interface SupportResult {
  supported: boolean;
  problems: string[];
  /** Catalogue names the customer might mean (only when not supported). */
  candidates: string[];
}

/** Lower case, hyphens as spaces, punctuation kept as word breaks. */
function forWordMatching(text: string): string {
  return normaliseText(text).replace(/-/g, " ").replace(/\s+/g, " ");
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** True if the phrase appears as whole words in the text. */
export function containsPhrase(text: string, phrase: string): boolean {
  const p = forWordMatching(phrase);
  if (p === "") return false;
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(p)}($|[^a-z0-9])`).test(forWordMatching(text));
}

/** True if every match word (any one of its "|" alternatives) appears in at least one quote. */
export function satisfiesMatchWords(matchWords: string[], quotes: string[]): boolean {
  return matchWords.every((entry) =>
    entry.split("|").some((alternative) => quotes.some((q) => containsPhrase(q, alternative))),
  );
}

function missingMatchWords(matchWords: string[], quotes: string[]): string[] {
  return matchWords.filter((entry) => !satisfiesMatchWords([entry], quotes));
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
  const wordsOf = (name: string) => forWordMatching(name).split(/[^a-z0-9]+/).filter(Boolean);
  // "basin" and "basins" count as the same word here.
  const sameWord = (a: string, b: string) => a === b || `${a}s` === b || `${b}s` === a;
  const hasWord = (words: string[], w: string) => words.some((x) => sameWord(x, w));
  const sharedByAll = wordsOf(options[0].name).filter((w) => options.every((o) => hasWord(wordsOf(o.name), w)));

  return options
    .filter((o) => {
      const nameWords = wordsOf(o.name).filter((w) => !hasWord(sharedByAll, w));
      const matchAlternatives = o.match_words.flatMap((entry) => entry.split("|"));
      return [...nameWords, ...matchAlternatives].some((w) => quotes.some((q) => containsPhrase(q, w)));
    })
    .map((o) => o.name);
}

export function checkOptionSupport(
  field: OptionField,
  value: string,
  customerQuotes: string[],
  modelCandidates: string[] = [],
  cat: Catalogue = defaultCatalogue,
): SupportResult {
  const options = optionsFor(field, cat);
  const fullyMatched = options.filter((o) => satisfiesMatchWords(o.match_words, customerQuotes)).map((o) => o.name);
  const fromModel = modelCandidates.flatMap((c) => findOption(field, c, cat)?.name ?? []);
  // Options the words fully fit are the best suggestions; otherwise fall back to looser hints.
  const suggested = fullyMatched.length > 0 ? fullyMatched : hintedOptions(field, customerQuotes, cat);
  const candidatesInOrder = (extra: string[] = []) => {
    const pool = [...suggested, ...fromModel, ...extra];
    return options.map((o) => o.name).filter((n) => pool.includes(n));
  };

  const chosen = findOption(field, value, cat);
  if (!chosen) {
    // Not in the catalogue: the catalogue check explains why. Just offer what the words hint at.
    return { supported: false, problems: [], candidates: candidatesInOrder() };
  }

  const missing = missingMatchWords(chosen.match_words, customerQuotes);
  if (missing.length > 0) {
    return {
      supported: false,
      problems: [
        `The customer's words don't say which ${optionWord(field)} they want: ${chosen.name} needs ${missing
          .map(describeWord)
          .join(" and ")}.`,
      ],
      candidates: candidatesInOrder([chosen.name]),
    };
  }

  const others = fullyMatched.filter((n) => n !== chosen.name);
  if (others.length > 0) {
    return {
      supported: false,
      problems: [`The customer's words could also mean ${others.join(" or ")}.`],
      candidates: candidatesInOrder(),
    };
  }

  return { supported: true, problems: [], candidates: [] };
}

/** A size is supported if the number appears in the customer's words (e.g. "1300mm wide" for 1300). */
export function checkNumberSupport(label: string, value: number, customerQuotes: string[]): SupportResult {
  const pattern = new RegExp(`(?<!\\d)${value}(?!\\d)`);
  if (customerQuotes.some((q) => pattern.test(q))) return { supported: true, problems: [], candidates: [] };
  return {
    supported: false,
    problems: [`The customer's words don't mention ${value} for the ${label.toLowerCase()}.`],
    candidates: [],
  };
}
