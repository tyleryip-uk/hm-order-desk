/**
 * One-line status for the order board.
 *
 *   "Ready to quote"                      only when all 8 product fields are confirmed
 *   "Waiting on customer: taps, waste"    product fields the customer hasn't decided
 *   "Needs staff check: paint colour"     fields in conflict or unverified
 *
 * Both of the last two can show at once. Partner and delivery details don't block a
 * quote when missing, but if present and not confirmed they need a staff check.
 */

import { FIELD_NAMES } from "./build";
import { PRODUCT_FIELDS, type OrderSpec, type SpecField } from "./types";

export interface OrderSummary {
  readyToQuote: boolean;
  waitingOnCustomer: string[];
  needsStaffCheck: string[];
  /** e.g. "Waiting on customer: taps, waste · Needs staff check: paint colour" */
  text: string;
}

const needsCheck = (f: SpecField<unknown>) => f.status === "conflict" || f.status === "unverified";

export function summariseOrder(spec: OrderSpec): OrderSummary {
  const waitingOnCustomer = PRODUCT_FIELDS.filter((f) => spec.product[f].status === "missing").map(
    (f) => FIELD_NAMES[f],
  );

  const details = { partner: spec.details.partner, deliveryTown: spec.details.deliveryTown, deliveryWeek: spec.details.deliveryWeek };
  const needsStaffCheck = [
    ...PRODUCT_FIELDS.filter((f) => needsCheck(spec.product[f])).map((f) => FIELD_NAMES[f]),
    ...(Object.keys(details) as (keyof typeof details)[]).filter((f) => needsCheck(details[f])).map((f) => FIELD_NAMES[f]),
  ];

  const readyToQuote = PRODUCT_FIELDS.every((f) => spec.product[f].status === "confirmed") && needsStaffCheck.length === 0;

  const parts: string[] = [];
  if (waitingOnCustomer.length > 0) parts.push(`Waiting on customer: ${waitingOnCustomer.join(", ")}`);
  if (needsStaffCheck.length > 0) parts.push(`Needs staff check: ${needsStaffCheck.join(", ")}`);

  return {
    readyToQuote,
    waitingOnCustomer,
    needsStaffCheck,
    text: readyToQuote ? "Ready to quote" : parts.join(" · "),
  };
}
