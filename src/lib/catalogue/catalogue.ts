/**
 * Loads data/catalogue.json and checks it has the shape the app expects,
 * so a typo in the catalogue file fails loudly instead of silently allowing anything.
 */

import { z } from "zod";
import rawCatalogue from "../../../data/catalogue.json";

const option = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  /** Words the customer must use for this option to be confirmed; "|" separates alternatives. */
  match_words: z.array(z.string().min(1)).min(1),
});

const catalogueSchema = z.object({
  sizes: z.object({
    width_mm: z.object({ min: z.number(), max: z.number(), step: z.number().positive() }),
    height_mm: z.object({ options: z.array(z.number()).min(1) }),
    depth_mm: z.object({ options: z.array(z.number()).min(1) }),
  }),
  paint_colours: z.array(option).min(1),
  stone_tops: z.array(option).min(1),
  basins: z
    .array(
      option.extend({
        min_width_mm: z.number().optional(),
        /** How many taps this basin usually needs. Missing means 1. */
        taps_expected: z.number().int().positive().optional(),
      }),
    )
    .min(1),
  /** finish: e.g. "Brushed Brass", to find the waste that matches the taps. */
  taps: z.array(option.extend({ finish: z.string().min(1) })).min(1),
  wastes: z.array(option.extend({ finish: z.string().min(1) })).min(1),
  partners: z.array(option),
});

export type Catalogue = z.infer<typeof catalogueSchema>;
export type CatalogueOption = z.infer<typeof option>;

export function loadCatalogue(data: unknown = rawCatalogue): Catalogue {
  return catalogueSchema.parse(data);
}

export const catalogue: Catalogue = loadCatalogue();
