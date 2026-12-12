/**
 * Which questions a chase message to the customer should ask, worked out from the order spec.
 * No AI: the same order always gives the same questions.
 *
 *   Field state                                          Question
 *   missing product field                               "Which taps would you like?" (missing sizes asked together)
 *   conflict with candidates the customer must pick from "For the paint colour, did you mean Lichen Green or Forest Green?"
 *   unverified, or a problem approval can't fix          "Could you confirm which taps you'd like?"
 *   conflict staff can approve (e.g. a changed value)    not asked: staff approve it on the order page
 *   confirmed                                            not asked
 *
 * The customer's own wording and any value we couldn't check are never repeated back to
 * them: questions only use field names and catalogue option names.
 * Partner and delivery details don't block a quote, so they're not chased here.
 *
 * When the waste is missing and the taps are known, the waste question also names the
 * waste(s) in the same finish as the taps, from the catalogue's `finish` facts only.
 * "Known" means the taps are an exact catalogue option and either confirmed or only
 * waiting for a staff OK (quotes verified, no catalogue or rule problem).
 */

import { optionsFor, type OptionField } from "@/lib/catalogue/check";
import { catalogue as defaultCatalogue, type Catalogue } from "@/lib/catalogue/catalogue";
import { formatValue } from "@/lib/spec/labels";
import { PRODUCT_FIELDS, type OrderSpec, type ProductField, type SpecField } from "@/lib/spec/types";

export type ChaseQuestionKind = "missing" | "choose" | "confirm";

export interface ChaseQuestion {
  kind: ChaseQuestionKind;
  /** One field, or for missing sizes every missing size (asked as one question). */
  fields: ProductField[];
  /**
   * choose: the candidates to pick from ("Lichen Green", "1300 mm").
   * missing / confirm: the catalogue options for an option field, for the email to list (empty for sizes).
   */
  options: string[];
  /** Waste only: the catalogue wastes in the same finish as the customer's taps. */
  matchesTaps?: { finish: string; wastes: string[] };
}

export const SIZE_FIELDS: readonly ProductField[] = ["widthMm", "heightMm", "depthMm"];

const OPTION_FIELDS: Partial<Record<ProductField, OptionField>> = {
  paintColour: "paintColour",
  stoneTop: "stoneTop",
  basin: "basin",
  taps: "taps",
  waste: "waste",
};

function catalogueOptions(field: ProductField, cat: Catalogue): string[] {
  const optionField = OPTION_FIELDS[field];
  return optionField ? optionsFor(optionField, cat).map((o) => o.name) : [];
}

/** The taps' finish and the wastes in that finish, if the taps are known and a waste matches. */
export function wastesMatchingTaps(taps: SpecField<string>, cat: Catalogue): ChaseQuestion["matchesTaps"] {
  const known = taps.status === "confirmed" || (taps.status === "conflict" && taps.action.kind === "approve");
  if (!known || taps.value === null) return undefined;
  const tap = cat.taps.find((t) => t.name === taps.value);
  if (!tap) return undefined;
  const wastes = cat.wastes.filter((w) => w.finish === tap.finish).map((w) => w.name);
  return wastes.length > 0 ? { finish: tap.finish, wastes } : undefined;
}

/** The question one field needs, or null if staff can settle it (or it's already confirmed). */
function questionFor(field: ProductField, f: SpecField<string | number>, cat: Catalogue): ChaseQuestion | null {
  if (f.status === "confirmed") return null;
  if (f.status === "missing") return { kind: "missing", fields: [field], options: catalogueOptions(field, cat) };
  if (f.status === "unverified") return { kind: "confirm", fields: [field], options: catalogueOptions(field, cat) };
  // conflict
  if (f.candidates.length > 0) {
    return { kind: "choose", fields: [field], options: f.candidates.map((c) => formatValue(field, c)) };
  }
  if (f.action.kind === "none") return { kind: "confirm", fields: [field], options: catalogueOptions(field, cat) };
  return null; // staff can approve it
}

/** The questions to ask, in the order of the spec table. Empty if there's nothing to ask. */
export function chaseQuestions(spec: OrderSpec, cat: Catalogue = defaultCatalogue): ChaseQuestion[] {
  const questions: ChaseQuestion[] = [];
  for (const field of PRODUCT_FIELDS) {
    const q = questionFor(field, spec.product[field], cat);
    if (!q) continue;
    if (field === "waste" && q.kind === "missing") {
      const matchesTaps = wastesMatchingTaps(spec.product.taps, cat);
      if (matchesTaps) q.matchesTaps = matchesTaps;
    }
    const previous = questions[questions.length - 1];
    const bothMissingSizes =
      q.kind === "missing" && SIZE_FIELDS.includes(field) && previous?.kind === "missing" && SIZE_FIELDS.includes(previous.fields[0]);
    if (bothMissingSizes) previous.fields.push(field);
    else questions.push(q);
  }
  return questions;
}
