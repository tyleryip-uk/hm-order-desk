/**
 * Evidence check (Trust rule 1): every quote must appear verbatim in the message it
 * names, and at least one quote must come from the customer.
 *
 * Who sent a message and when always come from the parsed conversation, never from
 * the model, so the model can't pass off a staff message as the customer's words.
 */

import type { Message } from "@/lib/conversation/types";
import type { Sender } from "@/lib/spec/types";
import { normaliseText } from "@/lib/text/normalise";

/** A quote as proposed by the model: the words and the message they came from. */
export interface ProposedQuote {
  quote: string;
  messageId: string;
}

export interface QuoteCheck {
  quote: string;
  messageId: string;
  ok: boolean;
  /** From the real message; null if the message doesn't exist. */
  sender: Sender | null;
  timestamp: string | null;
  problem?: string;
}

export interface EvidenceResult {
  /** True only if every quote passed and at least one is from the customer. */
  ok: boolean;
  quotes: QuoteCheck[];
  problems: string[];
  /** Quotes that passed and come from customer messages (used by the support check). */
  customerQuotes: string[];
}

/** True if the quote appears in the text, ignoring only the differences listed in normaliseText. */
export function quoteAppearsIn(quote: string, text: string): boolean {
  const q = normaliseText(quote);
  return q !== "" && normaliseText(text).includes(q);
}

export function checkQuote(proposed: ProposedQuote, messages: Message[]): QuoteCheck {
  const { quote, messageId } = proposed;
  const fail = (problem: string, message?: Message): QuoteCheck => ({
    quote,
    messageId,
    ok: false,
    sender: message?.sender ?? null,
    timestamp: message?.timestamp ?? null,
    problem,
  });

  if (normaliseText(quote) === "") return fail("A quote is empty.");

  const message = messages.find((m) => m.id === messageId);
  if (!message) return fail(`"${quote}" points to a message that doesn't exist (${messageId}).`);

  if (!quoteAppearsIn(quote, message.text)) {
    const foundIn = messages.find((m) => quoteAppearsIn(quote, m.text));
    return fail(
      foundIn
        ? `"${quote}" isn't in the message it was linked to (it's in the message from ${foundIn.senderName} at ${foundIn.timestamp}).`
        : `"${quote}" doesn't appear word for word in the conversation.`,
      message,
    );
  }

  return { quote, messageId, ok: true, sender: message.sender, timestamp: message.timestamp };
}

export function checkEvidence(proposed: ProposedQuote[], messages: Message[]): EvidenceResult {
  const quotes = proposed.map((p) => checkQuote(p, messages));
  const problems = quotes.flatMap((q) => (q.problem ? [q.problem] : []));
  const customerQuotes = quotes.filter((q) => q.ok && q.sender === "customer").map((q) => q.quote);

  if (quotes.length === 0) {
    problems.push("There's no quote from the conversation to back this up.");
  } else if (customerQuotes.length === 0 && problems.length === 0) {
    problems.push("Only Hollins & Marsh messages mention this; the customer hasn't said it in their own words.");
  }

  return { ok: problems.length === 0, quotes, problems, customerQuotes };
}
