/**
 * Everything the order page shows, worked out in advance so the page components only
 * display it: the field table, the notes, the conversation, and for each field or note
 * the exact places to highlight in the messages.
 */

import { andList, DRAFT_CHANNELS, defaultDraftChannel, draftChaseMessage, fieldWords, type ChaseDraft, type DraftChannel } from "@/lib/chase/draft";
import { chaseQuestions } from "@/lib/chase/questions";
import { approvalFieldLabel, isWithdrawn, type ApprovalEntry, type LogEntry } from "@/lib/approvals/log";
import type { Message } from "@/lib/conversation/types";
import { sheetNoteParts, sheetNotes } from "@/lib/sheet/notes";
import { FIELD_LABELS, formatApprovalTime, formatMessageTime, formatValue, orList, senderLabel, STATUS_LABELS } from "@/lib/spec/labels";
import {
  PRODUCT_FIELDS,
  type Approval,
  type Evidence,
  type FieldStatus,
  type NoteField,
  type OrderSpec,
  type SpecField,
} from "@/lib/spec/types";
import { findQuoteRanges, type Highlight, type HighlightKind } from "@/lib/text/highlight";
import { SHEET_COLUMNS } from "@/lib/sheet/columns";
import { ROW_PROBLEMS, sheetRow } from "@/lib/sheet/row";
import { summariseOrder } from "@/lib/spec/summary";
import { boardCard, type BoardCard } from "./board";
import type { Order } from "./order";

export interface QuoteView {
  quote: string;
  messageId: string;
  /** "Emma Clarke" or "Hollins & Marsh". */
  senderLabel: string;
  senderIsCustomer: boolean;
  timeLabel: string;
  /** False if the quote wasn't found word for word in its message. */
  found: boolean;
  problem?: string;
  kind: HighlightKind;
  /** For an earlier choice: the value it was for, e.g. "1100 mm". */
  earlierValue?: string;
}

/** Something staff can select to see its quotes: a field or a note. */
export interface Selectable {
  /** e.g. "widthMm" or "note-0". */
  key: string;
  /** e.g. "Width (mm)" or the note's text. */
  label: string;
  quotes: QuoteView[];
  /** Where to highlight, per message id. */
  highlights: Record<string, Highlight[]>;
  /** Read out by screen readers when this is selected. */
  announcement: string;
}

/** What staff can do with a field, ready to show. */
export type ActionView =
  /** One button, e.g. "Approve 1300 mm". */
  | { kind: "approve"; value: string | number; buttonLabel: string }
  /** Staff must pick one option, then approve the choice. */
  | {
      kind: "choose";
      options: { value: string | number; label: string }[];
      /** Shown beside the options if "Approve choice" is clicked with nothing picked. */
      chooseFirstMessage: string;
    }
  /** Nothing to do, or why approval can't help. */
  | { kind: "none"; reason: string | null };

/** "Approved by Priya, Fri 11 Dec 2026, 14:05" and the approval's id (for Withdraw). */
export interface ApprovedView {
  label: string;
  /** Null for an approval without an id (not saved by the app), which can't be withdrawn. */
  approvalId: string | null;
}

export interface FieldRowView extends Selectable {
  /** "1300 mm", or "Not given yet". */
  valueText: string;
  /** False if there's no value yet. */
  given: boolean;
  status: FieldStatus;
  statusLabel: string;
  /** "1100 mm (Wed 11 Nov 2026, 14:22)", oldest first. */
  earlier: string[];
  /** Catalogue options the customer might mean. */
  candidates: string[];
  problems: string[];
  action: ActionView;
  approved: ApprovedView | null;
}

export interface NoteView extends Selectable {
  /** The note's exact text: the only thing that can be approved. */
  text: string;
  verified: boolean;
  /** True for an unverified suggestion nobody has approved yet. */
  canApprove: boolean;
  approved: ApprovedView | null;
  /** "Quoted from the customer" or "Unverified suggestion: not added to the sheet unless approved". */
  statusLabel: string;
  problems: string[];
  /** The customer's own words behind the note, shown beside it (only quotes found word for word). */
  customerQuotes: QuoteView[];
}

export interface MessageView {
  id: string;
  senderLabel: string;
  senderIsCustomer: boolean;
  timeLabel: string;
  channel: string;
  subject?: string;
  text: string;
}

export interface OrderPageView {
  card: BoardCard;
  /** Plain-English reason, if Claude's answer couldn't be used. */
  error: string | null;
  /** The model that produced the result, if known. */
  model: string | null;
  product: FieldRowView[];
  details: FieldRowView[];
  notes: NoteView[];
  /** What would go in the sheet's Notes column. */
  sheetNotes: string;
  messages: MessageView[];
  /** Every approval and withdrawal for this order, newest first. */
  history: HistoryItemView[];
  /** The draft message to the customer, or why none is needed. Null if Claude's answer couldn't be used. */
  chase: ChaseView | null;
  /** The row for the Google Sheet, or why the order can't go in yet. Null if Claude's answer couldn't be used. */
  sheet: SheetView | null;
}

/** The sheet row to preview before anything is written. */
export type SheetView =
  | {
      kind: "row";
      /** Exactly what will be written, in column order (Order ID blank until it's written). */
      cells: string[];
      columns: { name: string; value: string }[];
      /** The delivery year staff must confirm, and why (e.g. the customer didn't say it). */
      yearToConfirm: { year: number; reason: string } | null;
      warnings: string[];
      /** Each part of the Notes cell with where it comes from, shown beside it in the preview. */
      noteSources: { text: string; sources: string[] }[];
    }
  | { kind: "not-ready"; message: string };

export const SHEET_NOT_READY = "This order can be added to the sheet once it's Ready to quote.";

/**
 * A message staff can copy and send to the customer themselves (the app never sends it),
 * drafted for each channel; or why there's nothing to ask.
 */
export type ChaseView =
  | {
      kind: "draft";
      /** The channel the customer last wrote on (Phone or unknown → Email). */
      defaultChannel: DraftChannel;
      /** e.g. "paint colour, taps and waste". */
      asksAbout: string;
      drafts: Record<DraftChannel, ChaseDraft>;
    }
  | { kind: "none"; message: string };

export const NOTHING_TO_ASK = {
  ready: "Nothing to ask the customer: this order is ready to quote.",
  staffOnly: "Nothing to ask the customer. The fields that still need a check can be approved on this page.",
} as const;

export interface HistoryItemView {
  id: string;
  /** e.g. "Approved Width (mm): 1300 mm" or "Withdrew the approval of Width (mm): 1300 mm". */
  text: string;
  /** "Priya, Fri 11 Dec 2026, 14:05". */
  byLine: string;
  /** The problems staff saw when approving (empty for a withdrawal). */
  reviewed: string[];
  /** Approvals only: "In use", "Withdrawn", or why it isn't used. */
  state: string | null;
}

export const NOT_GIVEN = "Not given yet";
export const NOTE_LABELS = {
  verified: "Quoted from the customer",
  unverified: "Unverified suggestion: not added to the sheet unless approved",
  approved: "Unverified suggestion, approved for the sheet",
} as const;

export const HISTORY_STATES = {
  inUse: "In use",
  withdrawn: "Withdrawn",
  notInUse: "Not in use: it doesn't match what the order shows now",
} as const;

function approvedView(approval: Approval | null): ApprovedView | null {
  if (!approval) return null;
  return {
    label: `Approved by ${approval.approvedBy}, ${formatApprovalTime(approval.approvedAt)}`,
    approvalId: approval.id ?? null,
  };
}

function actionView(key: string, field: SpecField<string | number>, quantity?: number): ActionView {
  const action = field.action;
  if (action.kind === "approve") {
    return { kind: "approve", value: action.value, buttonLabel: `Approve ${formatValue(key, action.value, quantity)}` };
  }
  if (action.kind === "choose") {
    const options = action.options.map((o) => ({ value: o, label: formatValue(key, o, quantity) }));
    return { kind: "choose", options, chooseFirstMessage: `Please choose ${orList(options.map((o) => o.label))} first.` };
  }
  return action;
}

function quoteView(e: Evidence, kind: HighlightKind, messages: Message[], earlierValue?: string): QuoteView {
  const message = messages.find((m) => m.id === e.messageId);
  return {
    quote: e.quote,
    messageId: e.messageId,
    senderLabel: message ? senderLabel(message) : "Unknown sender",
    senderIsCustomer: message?.sender === "customer",
    timeLabel: formatMessageTime(e.timestamp),
    found: e.verified,
    ...(e.problem ? { problem: e.problem } : {}),
    kind,
    ...(earlierValue !== undefined ? { earlierValue } : {}),
  };
}

/** Highlights for the quotes that were found, grouped by message. */
function highlightsFor(quotes: QuoteView[], messages: Message[]): Record<string, Highlight[]> {
  const byMessage: Record<string, Highlight[]> = {};
  for (const q of quotes.filter((q) => q.found)) {
    const message = messages.find((m) => m.id === q.messageId);
    if (!message) continue;
    const ranges = findQuoteRanges(message.text, q.quote).map((r) => ({ ...r, kind: q.kind }));
    (byMessage[q.messageId] ??= []).push(...ranges);
  }
  return byMessage;
}

function fieldRow(
  key: string,
  label: string,
  field: SpecField<string | number>,
  messages: Message[],
  quantity?: number,
): FieldRowView {
  const quotes = [
    ...field.evidence.map((e) => quoteView(e, "current", messages)),
    ...field.history.flatMap((h) => h.evidence.map((e) => quoteView(e, "earlier", messages, formatValue(key, h.value)))),
  ];
  const earlier = field.history.map((h) => {
    const time = h.evidence.find((e) => e.verified && e.sender === "customer")?.timestamp ?? h.evidence[0]?.timestamp ?? null;
    return `${formatValue(key, h.value)} (${formatMessageTime(time)})`;
  });
  return {
    key,
    label,
    valueText: field.value === null ? NOT_GIVEN : formatValue(key, field.value, quantity),
    given: field.value !== null,
    status: field.status,
    statusLabel: STATUS_LABELS[field.status],
    earlier,
    candidates: field.candidates.map((c) => formatValue(key, c)),
    problems: field.problems,
    action: actionView(key, field, quantity),
    approved: approvedView(field.approval),
    quotes,
    highlights: highlightsFor(quotes, messages),
    announcement: selectionAnnouncement(label, quotes),
  };
}

function noteView(note: NoteField, index: number, messages: Message[]): NoteView {
  const quotes = note.evidence.map((e) => quoteView(e, "current", messages));
  const verified = note.status === "confirmed";
  return {
    key: `note-${index}`,
    label: note.text,
    text: note.text,
    verified,
    canApprove: note.status === "unverified" && note.approval === null,
    approved: approvedView(note.approval),
    statusLabel: verified ? NOTE_LABELS.verified : note.approval ? NOTE_LABELS.approved : NOTE_LABELS.unverified,
    problems: note.problems,
    customerQuotes: quotes.filter((q) => q.found && q.senderIsCustomer),
    quotes,
    highlights: highlightsFor(quotes, messages),
    announcement: selectionAnnouncement(note.text, quotes),
  };
}

function messageView(m: Message): MessageView {
  return {
    id: m.id,
    senderLabel: senderLabel(m),
    senderIsCustomer: m.sender === "customer",
    timeLabel: formatMessageTime(m.timestamp),
    channel: m.channel,
    ...(m.subject ? { subject: m.subject } : {}),
    text: m.text,
  };
}

/** The approval ids the order uses now (field and note approvals). */
function approvalIdsInUse(spec: OrderSpec | null): Set<string> {
  if (!spec) return new Set();
  const all = [
    ...PRODUCT_FIELDS.map((f) => spec.product[f].approval),
    spec.details.partner.approval,
    spec.details.deliveryTown.approval,
    spec.details.deliveryWeek.approval,
    ...spec.details.notes.map((n) => n.approval),
  ];
  return new Set(all.flatMap((a) => (a?.id ? [a.id] : [])));
}

function describeApproval(e: Pick<ApprovalEntry, "field" | "value" | "quantity">): string {
  if (e.field === "note") return `${approvalFieldLabel("note")}: “${e.value}”`;
  return `${approvalFieldLabel(e.field)}: ${formatValue(e.field, e.value, e.quantity)}`;
}

/** The order's approval log as a list for staff, newest first. */
export function approvalHistory(log: LogEntry[], spec: OrderSpec | null): HistoryItemView[] {
  const inUse = approvalIdsInUse(spec);
  const byId = new Map(log.filter((e): e is ApprovalEntry => e.type === "approval").map((e) => [e.id, e]));
  return [...log].reverse().map((e): HistoryItemView => {
    if (e.type === "withdrawal") {
      const approval = byId.get(e.approvalId);
      return {
        id: e.id,
        text: `Withdrew the approval of ${approval ? describeApproval(approval) : "an approval"}`,
        byLine: `${e.withdrawnBy}, ${formatApprovalTime(e.withdrawnAt)}`,
        reviewed: [],
        state: null,
      };
    }
    const choice = e.choseFrom ? ` (chosen from ${e.choseFrom.map((v) => formatValue(e.field, v, e.quantity)).join(" or ")})` : "";
    return {
      id: e.id,
      text: `${e.choseFrom ? "Chose" : "Approved"} ${describeApproval(e)}${choice}`,
      byLine: `${e.approvedBy}, ${formatApprovalTime(e.approvedAt)}`,
      reviewed: e.reviewed,
      state: isWithdrawn(log, e.id) ? HISTORY_STATES.withdrawn : inUse.has(e.id) ? HISTORY_STATES.inUse : HISTORY_STATES.notInUse,
    };
  });
}

/**
 * What screen readers hear (and staff see) once a change is saved:
 * "Approved: Width (mm) 1300 mm" or "Withdrawn: Stone top Arabescato Marble".
 * `log` must contain the entry (and, for a withdrawal, the approval it withdraws).
 */
export function savedAnnouncement(log: LogEntry[], entry: LogEntry): string {
  const what = (e: Pick<ApprovalEntry, "field" | "value" | "quantity">) =>
    e.field === "note" ? `${approvalFieldLabel("note")} “${e.value}”` : `${approvalFieldLabel(e.field)} ${formatValue(e.field, e.value, e.quantity)}`;
  if (entry.type === "approval") return `Approved: ${what(entry)}`;
  const approval = log.find((e): e is ApprovalEntry => e.type === "approval" && e.id === entry.approvalId);
  return approval ? `Withdrawn: ${what(approval)}` : "Withdrawn";
}

/** The chase draft for an order whose spec could be read. */
export function chaseView(order: Order & { result: { ok: true } }): ChaseView {
  const { spec } = order.result;
  if (summariseOrder(spec).readyToQuote) return { kind: "none", message: NOTHING_TO_ASK.ready };
  const questions = chaseQuestions(spec);
  if (questions.length === 0) return { kind: "none", message: NOTHING_TO_ASK.staffOnly };
  const drafts = Object.fromEntries(
    DRAFT_CHANNELS.map((c) => [c, draftChaseMessage(questions, c, order.conversation)]),
  ) as Record<DraftChannel, ChaseDraft>;
  return {
    kind: "draft",
    defaultChannel: defaultDraftChannel(order.conversation),
    asksAbout: andList(questions.flatMap((q) => q.fields.map(fieldWords))),
    drafts,
  };
}

/** The sheet row preview for an order whose spec could be read. */
export function sheetView(order: Order): SheetView {
  const row = sheetRow(order);
  if (!row.ok) return { kind: "not-ready", message: row.problem === ROW_PROBLEMS.notReady ? SHEET_NOT_READY : row.problem };
  return {
    kind: "row",
    cells: row.cells,
    columns: SHEET_COLUMNS.map((name, i) => ({ name, value: row.cells[i] })),
    yearToConfirm: row.yearToConfirm,
    warnings: row.warnings,
    noteSources: order.result.ok ? noteSources(order) : [],
  };
}

/** "“our plumber has already put the pipes in the wall.” (Emma Clarke, Tue 17 Nov 2026, 20:05)". */
function noteSources(order: Order): { text: string; sources: string[] }[] {
  if (!order.result.ok) return [];
  const messages = order.conversation.messages;
  return sheetNoteParts(order.result.spec).map((part) => {
    const quotes = part.customerQuotes.map((e) => quoteView(e, "current", messages)).map((q) => `“${q.quote}” (${q.senderLabel}, ${q.timeLabel})`);
    const approved = part.approvedBy ? [`Not found in the conversation; this exact text was approved by ${part.approvedBy}`] : [];
    return { text: part.text, sources: [...quotes, ...approved] };
  });
}

/** Everything the order page shows. `log` is the order's approval log (for the history). */
export function orderPageView(order: Order, log: LogEntry[] = []): OrderPageView {
  const { conversation, result } = order;
  const messages = conversation.messages;
  const base = {
    card: boardCard(order),
    model: result.model,
    messages: messages.map(messageView),
    history: approvalHistory(log, result.ok ? result.spec : null),
  };

  if (!result.ok) {
    return { ...base, error: result.error, product: [], details: [], notes: [], sheetNotes: "", chase: null, sheet: null };
  }

  const { product, details } = result.spec;
  return {
    ...base,
    error: null,
    product: PRODUCT_FIELDS.map((f) =>
      fieldRow(f, FIELD_LABELS[f], product[f], messages, f === "taps" ? product.taps.quantity : undefined),
    ),
    details: (["partner", "deliveryTown", "deliveryWeek"] as const).map((f) => fieldRow(f, FIELD_LABELS[f], details[f], messages)),
    notes: details.notes.map((n, i) => noteView(n, i, messages)),
    sheetNotes: sheetNotes(result.spec),
    chase: chaseView({ ...order, result }),
    sheet: sheetView(order),
  };
}

/** "2 quotes highlighted, from Emma Clarke (Mon 16 Nov 2026, 09:12) and …" for screen readers. */
export function selectionAnnouncement(label: string, quotes: QuoteView[]): string {
  const found = quotes.filter((q) => q.found);
  const missing = quotes.length - found.length;
  if (quotes.length === 0) return `${label}: no quotes from the conversation.`;
  const sources = [...new Set(found.map((q) => `${q.senderLabel} (${q.timeLabel})`))];
  const parts = [
    found.length > 0
      ? `${found.length} ${found.length === 1 ? "quote" : "quotes"} highlighted, from ${sources.join(" and ")}`
      : "No quotes could be highlighted",
  ];
  if (missing > 0) parts.push(`${missing} not found in the conversation`);
  return `${label}: ${parts.join("; ")}.`;
}
