/**
 * Converts the customer's delivery wording ("the week of 18 January") to the sheet's format
 * ("w/c 18 Jan 2027").
 *
 * Never guesses beyond what the words say:
 *   - one date only: wording with more than one date ("between 11 and 18 Jan") isn't converted;
 *   - numbers are read the UK way (18/1 is 18 January);
 *   - a missing year is the next 18 January on or after the date of the customer's message,
 *     and is marked as assumed so staff confirm it;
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
      /** True if the customer didn't give the year (staff must confirm it). */
      assumedYear: boolean;
      warnings: string[];
    }
  | { ok: false; problem: string };

export const DELIVERY_WEEK_PROBLEMS = {
  noDate: "No date could be read from the customer's words, so Delivery week is left blank.",
  severalDates: "The customer's words have more than one date, so Delivery week is left blank.",
  badDate: "That date doesn't exist, so Delivery week is left blank.",
  noYear: "The customer didn't give a year and the message date is unknown, so Delivery week is left blank.",
} as const;

function utcDate(year: number, month: number, day: number): Date | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? d : null;
}

/**
 * `wording`: the customer's words, e.g. "the week of 18 January".
 * `messageTime`: when the customer wrote them, "YYYY-MM-DDTHH:mm" (null if unknown).
 */
export function deliveryWeek(wording: string, messageTime: string | null): DeliveryWeek {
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

  let year: number;
  let assumedYear = false;
  if (found.year !== undefined) {
    year = found.year.length === 2 ? 2000 + Number(found.year) : Number(found.year);
  } else {
    const ref = /^(\d{4})-(\d{2})-(\d{2})/.exec(messageTime ?? "");
    if (!ref) return { ok: false, problem: DELIVERY_WEEK_PROBLEMS.noYear };
    const [refYear, refMonth, refDay] = [Number(ref[1]), Number(ref[2]), Number(ref[3])];
    const sameYearIsLater = found.month > refMonth || (found.month === refMonth && found.day >= refDay);
    year = sameYearIsLater ? refYear : refYear + 1;
    assumedYear = true;
  }

  const date = utcDate(year, found.month, found.day);
  if (!date) return { ok: false, problem: DELIVERY_WEEK_PROBLEMS.badDate };

  const label = `${found.day} ${MONTHS[found.month - 1]} ${year}`;
  const weekday = WEEKDAYS[date.getUTCDay()];
  const warnings = weekday === "Monday" ? [] : [`${label} is a ${weekday}, not a Monday. Check which week the customer means.`];
  return { ok: true, text: `w/c ${label}`, year, assumedYear, warnings };
}
