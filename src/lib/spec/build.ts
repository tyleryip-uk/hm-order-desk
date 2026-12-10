/**
 * Turns the model's proposal into a checked OrderSpec. Pure: no API calls, no I/O.
 *
 * Every field goes through checkField. Rules involving several fields (double basin
 * width) are worked out on the latest values, then applied in a second pass.
 */

import { checkCrossFieldRules, type ProductValues } from "@/lib/catalogue/check";
import type { Conversation } from "@/lib/conversation/types";
import { checkField, type FieldKind, type ProposedField } from "./field";
import type { Approval, OrderSpec, ProductField, ProductSpec, SpecField } from "./types";

export interface OrderProposal {
  product: {
    widthMm: ProposedField<number>;
    heightMm: ProposedField<number>;
    depthMm: ProposedField<number>;
    paintColour: ProposedField<string>;
    stoneTop: ProposedField<string>;
    basin: ProposedField<string>;
    taps: ProposedField<string>;
    waste: ProposedField<string>;
  };
  partner: ProposedField<string>;
  deliveryTown: ProposedField<string>;
  deliveryWeek: ProposedField<string>;
  /** Extra details for the Notes column, e.g. "Taps x2". */
  notes: string[];
}

export const FIELD_NAMES = {
  widthMm: "width",
  heightMm: "height",
  depthMm: "depth",
  paintColour: "paint colour",
  stoneTop: "stone top",
  basin: "basin",
  taps: "taps",
  waste: "waste",
  partner: "partner",
  deliveryTown: "delivery town",
  deliveryWeek: "delivery week",
} as const;

const PRODUCT_KINDS: Record<ProductField, FieldKind> = {
  widthMm: { kind: "size", field: "widthMm" },
  heightMm: { kind: "size", field: "heightMm" },
  depthMm: { kind: "size", field: "depthMm" },
  paintColour: { kind: "option", field: "paintColour" },
  stoneTop: { kind: "option", field: "stoneTop" },
  basin: { kind: "option", field: "basin" },
  taps: { kind: "option", field: "taps" },
  waste: { kind: "option", field: "waste" },
};

export function buildOrderSpec(
  proposal: OrderProposal,
  conversation: Conversation,
  approvals: Approval[] = [],
): OrderSpec {
  const { messages } = conversation;

  const checkProduct = (rules: Partial<Record<ProductField, string[]>>): ProductSpec => {
    const one = <F extends ProductField>(field: F) =>
      checkField(PRODUCT_KINDS[field], proposal.product[field] as ProposedField<string | number>, messages, {
        name: FIELD_NAMES[field],
        approvalField: field,
        approvals,
        ruleProblems: rules[field] ?? [],
      });
    return {
      widthMm: one("widthMm") as SpecField<number>,
      heightMm: one("heightMm") as SpecField<number>,
      depthMm: one("depthMm") as SpecField<number>,
      paintColour: one("paintColour") as SpecField<string>,
      stoneTop: one("stoneTop") as SpecField<string>,
      basin: one("basin") as SpecField<string>,
      taps: one("taps") as SpecField<string>,
      waste: one("waste") as SpecField<string>,
    };
  };

  // Pass 1: latest values (including any candidate a person chose). Pass 2: with cross-field rules.
  const firstPass = checkProduct({});
  const values: ProductValues = {
    widthMm: firstPass.widthMm.value,
    heightMm: firstPass.heightMm.value,
    depthMm: firstPass.depthMm.value,
    paintColour: firstPass.paintColour.value,
    stoneTop: firstPass.stoneTop.value,
    basin: firstPass.basin.value,
    taps: firstPass.taps.value,
    waste: firstPass.waste.value,
  };
  const product = checkProduct(checkCrossFieldRules(values));

  return {
    product,
    details: {
      customer: conversation.customer ?? "",
      channel: conversation.channel,
      partner: checkField({ kind: "option", field: "partner" }, proposal.partner, messages, {
        name: FIELD_NAMES.partner,
        approvalField: "partner",
        approvals,
      }),
      deliveryTown: checkField({ kind: "mentioned-text" }, proposal.deliveryTown, messages, {
        name: FIELD_NAMES.deliveryTown,
        approvalField: "deliveryTown",
        approvals,
      }),
      deliveryWeek: checkField({ kind: "text" }, proposal.deliveryWeek, messages, {
        name: FIELD_NAMES.deliveryWeek,
        approvalField: "deliveryWeek",
        approvals,
      }),
      notes: proposal.notes,
    },
  };
}
