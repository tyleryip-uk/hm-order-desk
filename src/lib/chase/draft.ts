/**
 * Chase message drafts: plain, friendly templates built from the chase questions, in the
 * style of the channel the customer uses. No AI, so the same order always gives the same draft.
 *
 *   WhatsApp:  short and informal, one line per question.
 *   Email:     subject, greeting, numbered questions (with our options listed), sign-off.
 *   Instagram: short, says what we still need and asks them to email the details.
 *
 * WhatsApp and email also name the waste matching the customer's taps, when there is one.
 *
 * These are drafts only. The app never sends them: staff edit and send them themselves.
 */

import type { Conversation } from "@/lib/conversation/types";
import { orList } from "@/lib/spec/labels";
import type { ProductField } from "@/lib/spec/types";
import { SIZE_FIELDS, type ChaseQuestion } from "./questions";

export const DRAFT_CHANNELS = ["WhatsApp", "Email", "Instagram"] as const;
export type DraftChannel = (typeof DRAFT_CHANNELS)[number];

/** Where Instagram customers are asked to send their details. */
export const ORDERS_EMAIL = "orders@hollinsmarsh.example";
export const SIGN_OFF = "Hollins & Marsh";

export interface ChaseDraft {
  /** Email only. */
  subject: string | null;
  body: string;
}

/** Words for each field inside a sentence, e.g. "paint colour". */
const FIELD_WORDS: Record<ProductField, string> = {
  widthMm: "width",
  heightMm: "height",
  depthMm: "depth",
  paintColour: "paint colour",
  stoneTop: "stone top",
  basin: "basin",
  taps: "taps",
  waste: "waste",
};

/** "paintColour" → "paint colour". */
export function fieldWords(field: ProductField): string {
  return FIELD_WORDS[field];
}

/** ["A", "B", "C"] → "A, B and C". */
export function andList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const isSize = (q: ChaseQuestion) => SIZE_FIELDS.includes(q.fields[0]);
const words = (q: ChaseQuestion) => andList(q.fields.map((f) => FIELD_WORDS[f]));

/** The question as one sentence, e.g. "Which taps would you like?" */
export function questionText(q: ChaseQuestion): string {
  switch (q.kind) {
    case "missing":
      return isSize(q) ? `What ${words(q)} would you like, in mm?` : `Which ${words(q)} would you like?`;
    case "choose":
      return `For the ${words(q)}, did you mean ${orList(q.options)}?`;
    case "confirm":
      return isSize(q) ? `Could you confirm the ${words(q)} you'd like, in mm?` : `Could you confirm which ${words(q)} you'd like?`;
  }
}

/**
 * "To match your Brushed Brass taps, the matching option is the Click-clack Waste, Brushed Brass."
 * Null if the question has no matching waste.
 */
export function matchingWasteText(q: ChaseQuestion): string | null {
  if (!q.matchesTaps) return null;
  const { finish, wastes } = q.matchesTaps;
  const named = wastes.map((w) => `the ${w}`);
  return wastes.length === 1
    ? `To match your ${finish} taps, the matching option is ${named[0]}.`
    : `To match your ${finish} taps, the matching options are ${orList(named)}.`;
}

/** The question, followed by the matching waste line if there is one. */
function questionWithMatch(q: ChaseQuestion): string {
  const match = matchingWasteText(q);
  return match ? `${questionText(q)} ${match}` : questionText(q);
}

/** "Raj Patel" → "Raj". Null if there's no name to use. */
export function firstName(customer: string | null): string | null {
  const name = (customer ?? "").replace(/\([^)]*\)/g, "").trim().split(/\s+/)[0];
  return name ? name : null;
}

/**
 * The channel to draft in: the one the customer last wrote on (Daniel started on Instagram
 * but moved to email). Phone or unknown → Email.
 */
export function defaultDraftChannel(conversation: Conversation): DraftChannel {
  const last = conversation.messages.filter((m) => m.sender === "customer").at(-1)?.channel ?? conversation.channel;
  return last === "WhatsApp" || last === "Instagram" ? last : "Email";
}

/** "Re: Double vanity" from the latest email subject, or a plain subject if there isn't one. */
export function emailSubject(conversation: Conversation): string {
  const subject = conversation.messages.filter((m) => m.channel === "Email" && m.subject).at(-1)?.subject?.trim();
  if (!subject) return "A few questions about your vanity unit";
  return `Re: ${subject.replace(/^(re:\s*)+/i, "")}`;
}

function whatsApp(questions: ChaseQuestion[], name: string | null): string {
  const hi = `Hi ${name ?? "there"}! Thanks for your messages.`;
  if (questions.length === 1) {
    return `${hi} Just one thing before we can quote:\n\n${questionWithMatch(questions[0])}\n\nThanks!`;
  }
  const lines = questions.map((q) => `- ${questionWithMatch(q)}`).join("\n");
  return `${hi} Just a few things before we can quote:\n\n${lines}\n\nThanks!`;
}

/** The question, with our catalogue options listed under it when that helps the customer pick. */
function emailQuestion(q: ChaseQuestion): string {
  const text = questionWithMatch(q);
  if (q.kind === "choose" || q.options.length === 0) return text;
  return `${text} Our options are:\n${q.options.map((o) => `   - ${o}`).join("\n")}`;
}

function email(questions: ChaseQuestion[], name: string | null): string {
  const one = questions.length === 1;
  const intro = one
    ? "Thank you for your message. Before we can prepare your quote, we just need one more thing from you:"
    : "Thank you for your message. Before we can prepare your quote, we just need a few more details from you:";
  const list = one ? emailQuestion(questions[0]) : questions.map((q, i) => `${i + 1}. ${emailQuestion(q)}`).join("\n\n");
  const outro = one ? "Once we have this, we'll send your quote." : "Once we have these, we'll send your quote.";
  return `Hi ${name ?? "there"},\n\n${intro}\n\n${list}\n\n${outro}\n\nBest wishes,\n${SIGN_OFF}`;
}

function instagram(questions: ChaseQuestion[], name: string | null): string {
  const needed = andList(questions.flatMap((q) => q.fields.map((f) => FIELD_WORDS[f])));
  return (
    `Hi ${name ?? "there"}! Thanks for your message. Before we can quote, we just need to check your ${needed}. ` +
    `Could you email the details to ${ORDERS_EMAIL}? We'll pick it up from there. Thanks!`
  );
}

/** The draft for one channel. Expects at least one question. */
export function draftChaseMessage(
  questions: ChaseQuestion[],
  channel: DraftChannel,
  conversation: Conversation,
): ChaseDraft {
  const name = firstName(conversation.customer);
  switch (channel) {
    case "WhatsApp":
      return { subject: null, body: whatsApp(questions, name) };
    case "Email":
      return { subject: emailSubject(conversation), body: email(questions, name) };
    case "Instagram":
      return { subject: null, body: instagram(questions, name) };
  }
}
