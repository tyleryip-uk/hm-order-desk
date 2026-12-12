/**
 * Words staff see on screen: statuses, field names, values, senders and times.
 * Plain English for bathroom-furniture staff; status is always written out in words.
 */

import type { Message } from "@/lib/conversation/types";
import { PRODUCT_FIELD_LABELS, type ApprovableField, type FieldStatus } from "./types";

export const STATUS_LABELS: Record<FieldStatus, string> = {
  confirmed: "Confirmed",
  missing: "Waiting on customer",
  conflict: "Needs staff check",
  unverified: "Can't verify: quote not found",
};

export const FIELD_LABELS: Record<Exclude<ApprovableField, "note">, string> = {
  ...PRODUCT_FIELD_LABELS,
  partner: "Partner",
  deliveryTown: "Delivery town",
  deliveryWeek: "Delivery week",
};

const SIZE_FIELDS = new Set(["widthMm", "heightMm", "depthMm"]);

/** "1300 mm", "Heron Grey", "Deck Mixer, Brushed Brass × 2". */
export function formatValue(field: string, value: string | number, quantity?: number): string {
  const text = SIZE_FIELDS.has(field) ? `${value} mm` : String(value);
  return quantity !== undefined && quantity > 1 ? `${text} × ${quantity}` : text;
}

/** ["A", "B", "C"] → "A, B or C". */
export function orList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-16T09:12" (UK time as written) → "Mon 16 Nov 2026, 09:12". */
export function formatMessageTime(timestamp: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(timestamp ?? "");
  if (!m) return "unknown time";
  const [, y, mo, d, h, min] = m;
  const weekday = WEEKDAYS[new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d))).getUTCDay()];
  return `${weekday} ${Number(d)} ${MONTHS[Number(mo) - 1]} ${y}, ${h}:${min}`;
}

/** "Emma Clarke <emma@example.com>" → "Emma Clarke"; any staff sender → "Hollins & Marsh". */
export function senderLabel(message: Pick<Message, "sender" | "senderName">): string {
  if (message.sender === "staff") return "Hollins & Marsh";
  return message.senderName.replace(/\s*<[^>]*>\s*$/, "").trim() || message.senderName;
}

const UK_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** An ISO date-time (e.g. when someone approved) → "Fri 11 Dec 2026, 14:05", UK time. */
export function formatApprovalTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "unknown time";
  const p = Object.fromEntries(UK_TIME.formatToParts(date).map((part) => [part.type, part.value]));
  return `${p.weekday} ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}
