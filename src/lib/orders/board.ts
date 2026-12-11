/**
 * The order board: one card per order, sorted by what needs doing.
 *
 * Groups, in this order:
 *   1. Needs staff check   (including orders Claude's answer couldn't be used for)
 *   2. Waiting on customer
 *   3. Ready to quote
 * Within a group, the newest customer message comes first.
 */

import { formatMessageTime } from "@/lib/spec/labels";
import { summariseOrder } from "@/lib/spec/summary";
import { lastCustomerMessageAt, type Order } from "./order";

export const ACTION_GROUPS = ["needs-staff-check", "waiting-on-customer", "ready-to-quote"] as const;
export type ActionGroup = (typeof ACTION_GROUPS)[number];

export const ACTION_GROUP_LABELS: Record<ActionGroup, string> = {
  "needs-staff-check": "Needs staff check",
  "waiting-on-customer": "Waiting on customer",
  "ready-to-quote": "Ready to quote",
};

export interface BoardCard {
  id: string;
  customer: string;
  /** First contact channel, e.g. "WhatsApp". */
  channel: string;
  group: ActionGroup;
  groupLabel: string;
  /** e.g. "Waiting on customer: taps, waste · Needs staff check: paint colour". */
  summary: string;
  /** Notes that failed the evidence check and nobody has approved yet. */
  unverifiedNotes: number;
  lastCustomerMessageAt: string | null;
  lastCustomerMessageLabel: string;
}

export function boardCard(order: Order): BoardCard {
  const { conversation, result } = order;
  const at = lastCustomerMessageAt(conversation);
  const base = {
    id: order.id,
    customer: conversation.customer ?? "Unknown customer",
    channel: conversation.channel ?? "Unknown",
    lastCustomerMessageAt: at,
    lastCustomerMessageLabel: at ? formatMessageTime(at) : "No customer messages",
  };

  if (!result.ok) {
    return {
      ...base,
      group: "needs-staff-check",
      groupLabel: ACTION_GROUP_LABELS["needs-staff-check"],
      summary: "Needs review: Claude's answer couldn't be used",
      unverifiedNotes: 0,
    };
  }

  const summary = summariseOrder(result.spec);
  const group: ActionGroup =
    summary.needsStaffCheck.length > 0
      ? "needs-staff-check"
      : summary.waitingOnCustomer.length > 0
        ? "waiting-on-customer"
        : "ready-to-quote";

  return {
    ...base,
    group,
    groupLabel: ACTION_GROUP_LABELS[group],
    summary: summary.text,
    unverifiedNotes: result.spec.details.notes.filter((n) => n.status === "unverified" && n.approval === null).length,
  };
}

/** Sorts cards by action needed, then newest customer message first. Doesn't change the input. */
export function sortBoard(cards: BoardCard[]): BoardCard[] {
  return [...cards].sort((a, b) => {
    const byGroup = ACTION_GROUPS.indexOf(a.group) - ACTION_GROUPS.indexOf(b.group);
    if (byGroup !== 0) return byGroup;
    const aAt = a.lastCustomerMessageAt ?? "";
    const bAt = b.lastCustomerMessageAt ?? "";
    if (aAt !== bAt) return aAt < bAt ? 1 : -1;
    return a.customer.localeCompare(b.customer);
  });
}

/** "1 unverified note suggestion", "2 unverified note suggestions". */
export function unverifiedNotesLabel(count: number): string {
  return `${count} unverified note ${count === 1 ? "suggestion" : "suggestions"}`;
}
