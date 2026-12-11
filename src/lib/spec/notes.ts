/**
 * Checks the notes the model suggests for the sheet's Notes column.
 *
 * Each note needs at least one quote, checked by the same evidence check as every other
 * field (word for word, in the message it names, at least one from the customer).
 * A note that passes is confirmed. A note that fails is an unverified suggestion: staff
 * see it, and it only reaches the sheet if a person approves that exact text.
 */

import type { Message } from "@/lib/conversation/types";
import { checkEvidence, type ProposedQuote } from "@/lib/evidence/check";
import { sameValue, toEvidence } from "./field";
import type { Approval, NoteField } from "./types";

export interface ProposedNote {
  text: string;
  evidence: ProposedQuote[];
}

export function checkNote(note: ProposedNote, messages: Message[], approvals: Approval[] = []): NoteField {
  const text = note.text.trim();
  const evidence = checkEvidence(note.evidence, messages);
  const approval =
    approvals
      .filter((a) => a.field === "note" && sameValue(a.value, text))
      .sort((a, b) => a.approvedAt.localeCompare(b.approvedAt))
      .pop() ?? null;

  return {
    text,
    status: evidence.ok ? "confirmed" : "unverified",
    evidence: evidence.quotes.map(toEvidence),
    problems: evidence.problems,
    approval,
  };
}

/** Checks every note. Notes with no text are dropped. */
export function checkNotes(notes: ProposedNote[], messages: Message[], approvals: Approval[] = []): NoteField[] {
  return notes.filter((n) => n.text.trim() !== "").map((n) => checkNote(n, messages, approvals));
}

/** True if the note may be written to the sheet: verified, or approved by a person. */
export function noteGoesToSheet(note: NoteField): boolean {
  return note.status === "confirmed" || note.approval !== null;
}
