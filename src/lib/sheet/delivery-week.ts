/**
 * Converts the customer's delivery wording ("the week of 18 January") to the sheet's format
 * ("w/c 18 Jan 2027").
 *
 * Never guesses beyond what the words say:
 *   - one date only: wording with more than one date ("between 11 and 18 Jan") isn't converted;
 *   - numbers are read the UK way (18/1 is 18 January);
 *   - a missing year is the next 18 January on or after the date of the customer's message,
 *     and staff must confirm it;
 *   - a year the customer gave is used, but staff must confirm it if the date is before their
 *     message or more than 2 years after it (likely a typo);
 *   - a date that isn't a Monday is kept as given, with a warning.
 * If no single date can be read, the result says why and the sheet cell stays blank.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const MONTH_NAMES: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH = Object.keys(MONTH_NAMES).sort((a, b) => b.length - a.length).join("|");
const ORDINAL = "(?:st|nd|rd|th)?";

const PATTERNS: { re: RegExp; read: (m: RegExpMatchArray) => { day: number; month: number; year: string | undefined } }[] = [
  // 18 January, 18th of Jan 2027
  {
    re: new RegExp(`\\b(\\d{1,2})${ORDINAL}\\s+(?:of\\s+)?(${MONTH})\\.?(?:,?\\s+(\\d{4}))?\\b`, "i"),
    read: (m) => ({ day: Number(m[1]), month: MONTH_NAMES[m[2].toLowerCase()], year: m[3] }),
  },
  // January 18, Jan 18th, 2027
  {
    re: new RegExp(`\\b(${MONTH})\\.?\\s+(\\d{1,2})${ORDINAL}(?:,?\\s+(\\d{4}))?\\b`, "i"),
    read: (m) => ({ day: Number(m[2]), month: MONTH_NAMES[m[1].toLowerCase()], year: m[3] }),
  },
  // 18/1, 18/01/2027, 18.1.27 (UK order: day first)
  {
    re: /\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2}|\d{4}))?\b/,
    read: (m) => ({ day: Number(m[1]), month: Number(m[2]), year: m[3] }),
  },
];

export type DeliveryWeek =
  | {
      ok: true;
      /** "w/c 18 Jan 2027" */
      text: string;
      year: number;
      /** True if the customer didn't give the year. */
      assumedYear: boolean;
      /** Why staff must confirm the year before it goes in the sheet, or null if they needn't. */
      yearCheck: string | null;
      warnings: string[];
    }
  | { ok: false; problem: string };

export const DELIVERY_WEEK_PROBLEMS = {
  noDate: "No date could be read from the customer's words, so Delivery week is left blank.",
  severalDates: "The customer's words have other numbers as well as the date (perhaps a second date), so Delivery week is left blank.",
  badDate: "That date doesn't exist, so Delivery week is left blank.",
  noYear: "The customer didn't give a year and the message date is unknown, so Delivery week is left blank.",
} as const;

export const YEAR_CHECKS = {
  assumed: "the customer didn't say the year",
  past: "this date is before the customer's message",
  farAhead: "this date is more than 2 years after the customer's message",
} as const;

const MAX_YEARS_AHEAD = 2;

/** Shown (by the page and by the server) when a year to confirm hasn't been ticked. */
export const CONFIRM_YEAR_FIRST = "Please confirm the delivery year first.";

function utcDate(year: number, month: number, day: number): Date | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d : null;
}

/** One date read from words: day, month and the year if the words give one. */
export type ReadDate = { ok: true; day: number; month: number; year: number | null } | { ok: false; problem: string };

/**
 * Reads exactly one date from the words ("the week of 18th Jan", "w/c 18/1/27"). Shared by the
 * delivery-week evidence check (spec/field.ts) and the sheet conversion below.
 */
export function readSingleDate(wording: string): ReadDate {
  let found: { day: number; month: number; year: string | undefined; match: string } | null = null;
  for (const p of PATTERNS) {
    const m = wording.match(p.re);
    if (m) {
      found = { ...p.read(m), match: m[0] };
      break;
    }
  }
  if (!found) return { ok: false, problem: DELIVERY_WEEK_PROBLEMS.noDate };

  // Any other number outside the date means a second date or something we can't place.
  const rest = wording.replace(found.match, " ");
  if (/\d/.test(rest)) return { ok: false, problem: DELIVERY_WEEK_PROBLEMS.severalDates };

  const year = found.year === undefined ? null : found.year.length === 2 ? 2000 + Number(found.year) : Number(found.year);
  // A day or month that can't exist in any year (31 February, 18/13).
  if (!utcDate(year ?? 2028, found.month, found.day)) return { ok: false, problem: DELIVERY_WEEK_PROBLEMS.badDate };
  return { ok: true, day: found.day, month: found.month, year };
}

/** "18 Jan" (for messages to staff). */
export function dayMonthLabel(day: number, month: number): string {
  return `${day} ${MONTHS[month - 1]}`;
}

/**
 * `wording`: the customer's words, e.g. "the week of 18 January".
 * `messageTime`: when the customer wrote them, "YYYY-MM-DDTHH:mm" (null if unknown).
 */
export function deliveryWeek(wording: string, messageTime: string | null): DeliveryWeek {
  const found = readSingleDate(wording);
  if (!found.ok) return found;

  const ref = /^(\d{4})-(\d{2})-(\d{2})/.exec(messageTime ?? "");
  const written = ref ? utcDate(Number(ref[1]), Number(ref[2]), Number(ref[3])) : null;

  let year: number;
  let assumedYear = false;
  if (found.year !== null) {
    year = found.year;
  } else {
    if (!written) return { ok: false, problem: DELIVERY_WEEK_PROBLEMS.noYear };
    const refYear = written.getUTCFullYear();
    const sameYear = utcDate(refYear, found.month, found.day);
    year = sameYear && sameYear >= written ? refYear : refYear + 1;
    assumedYear = true;
  }

  const date = utcDate(year, found.month, found.day);
  if (!date) return { ok: false, problem: DELIVERY_WEEK_PROBLEMS.badDate };

  let yearCheck: string | null = assumedYear ? YEAR_CHECKS.assumed : null;
  if (!assumedYear && written) {
    const limit = new Date(written);
    limit.setUTCFullYear(limit.getUTCFullYear() + MAX_YEARS_AHEAD);
    if (date < written) yearCheck = YEAR_CHECKS.past;
    else if (date > limit) yearCheck = YEAR_CHECKS.farAhead;
  }

  const label = `${found.day} ${MONTHS[found.month - 1]} ${year}`;
  const weekday = WEEKDAYS[date.getUTCDay()];
  const warnings = weekday === "Monday" ? [] : [`${label} is a ${weekday}, not a Monday. Check which week the customer means.`];
  return { ok: true, text: `w/c ${label}`, year, assumedYear, yearCheck, warnings };
}
