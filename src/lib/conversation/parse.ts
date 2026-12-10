/**
 * Turns a conversation file (email thread, WhatsApp export, Instagram DMs, or a mix)
 * into a list of messages with ids, senders and timestamps.
 *
 * Expected layout (see data/conversations):
 *   - Optional header lines ("Channel: …", "Customer: …"), then a line "---".
 *   - Blocks separated by "---". A block may start with a label line
 *     ("Instagram DM", "Email", "WhatsApp") that sets the channel for that block.
 *   - Email blocks start with "From:" and have a "Date:" line, then a blank line, then the body.
 *   - Chat lines look like "[18/11/2026, 08:47:03] Name: text" or "[25/11/2026 21:14] name: text".
 *
 * Header lines other than Channel and Customer (e.g. "Expected outcome") are ignored and
 * never become messages, so they can't be used as evidence.
 */

import type { Channel, Sender } from "@/lib/spec/types";
import { normaliseText } from "@/lib/text/normalise";
import type { Conversation, Message } from "./types";

export class ConversationParseError extends Error {}

/** Names, handles and email domains that belong to Hollins & Marsh staff. */
const STAFF_IDENTIFIERS = ["hollins & marsh", "hollinsmarsh"];

const BLOCK_SEPARATOR = /^\s*---\s*$/;
const CHAT_LINE =
  /^\[(\d{2})\/(\d{2})\/(\d{4}),? (\d{2}):(\d{2})(?::(\d{2}))?\] ([^:]+): ?(.*)$/;
const EMAIL_DATE =
  /(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{4}),? (\d{1,2}):(\d{2})/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SECTION_LABELS: Record<string, Channel> = {
  "instagram dm": "Instagram",
  instagram: "Instagram",
  email: "Email",
  whatsapp: "WhatsApp",
};

export function senderType(name: string): Sender {
  const n = normaliseText(name);
  return STAFF_IDENTIFIERS.some((id) => n.includes(id)) ? "staff" : "customer";
}

/** Finds the first channel mentioned in text such as "Instagram DM, then email". */
export function channelFromText(text: string): Channel | null {
  const n = text.toLowerCase();
  const found: { channel: Channel; at: number }[] = [];
  const words: [string, Channel][] = [
    ["email", "Email"],
    ["whatsapp", "WhatsApp"],
    ["instagram", "Instagram"],
    ["phone", "Phone"],
  ];
  for (const [word, channel] of words) {
    const at = n.indexOf(word);
    if (at >= 0) found.push({ channel, at });
  }
  found.sort((a, b) => a.at - b.at);
  return found[0]?.channel ?? null;
}

export function parseConversation(raw: string): Conversation {
  const blocks = splitBlocks(raw.replace(/\r\n?/g, "\n"));

  let customer: string | null = null;
  let headerChannel: Channel | null = null;

  if (blocks.length > 0 && isHeaderBlock(blocks[0])) {
    const header = blocks.shift()!;
    for (const line of header) {
      const [key, ...rest] = line.split(":");
      const value = rest.join(":").trim();
      if (/^channel$/i.test(key.trim())) headerChannel = channelFromText(value);
      // "Daniel Okafor (fictional), referred by …" → "Daniel Okafor". Anything after the
      // name is a note for us, not evidence: partners must come from the messages.
      if (/^customer$/i.test(key.trim())) customer = value.split(/[(,]/)[0].trim() || null;
    }
  }

  const messages: Message[] = [];
  const nextId = () => `m${messages.length + 1}`;

  for (const block of blocks) {
    let lines = [...block];
    let blockChannel: Channel | null = null;

    const label = SECTION_LABELS[lines[0]?.trim().toLowerCase() ?? ""];
    if (label) {
      blockChannel = label;
      lines = trimBlankLines(lines.slice(1));
    }
    if (lines.length === 0) continue;

    if (/^From:/i.test(lines[0])) {
      messages.push(parseEmail(lines, nextId(), blockChannel ?? "Email"));
    } else {
      const chatChannel = blockChannel ?? headerChannel;
      if (!chatChannel) {
        throw new ConversationParseError(
          "Couldn't tell which app this chat came from. Add a line such as \"Channel: WhatsApp\" at the top.",
        );
      }
      for (const message of parseChat(lines, chatChannel)) {
        messages.push({ ...message, id: nextId() });
      }
    }
  }

  if (messages.length === 0) {
    throw new ConversationParseError("No messages found. Check the conversation was pasted in full.");
  }

  return { customer, channel: headerChannel ?? messages[0].channel, messages };
}

function splitBlocks(text: string): string[][] {
  const blocks: string[][] = [[]];
  for (const line of text.split("\n")) {
    if (BLOCK_SEPARATOR.test(line)) blocks.push([]);
    else blocks[blocks.length - 1].push(line);
  }
  return blocks.map(trimBlankLines).filter((b) => b.length > 0);
}

function trimBlankLines(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === "") start++;
  while (end > start && lines[end - 1].trim() === "") end--;
  return lines.slice(start, end);
}

function isHeaderBlock(lines: string[]): boolean {
  const looksLikeMessage = lines.some((l) => /^From:/i.test(l) || CHAT_LINE.test(l));
  return !looksLikeMessage && lines.some((l) => /^(channel|customer):/i.test(l));
}

function parseEmail(lines: string[], id: string, channel: Channel): Message {
  const headers: Record<string, string> = {};
  let i = 0;
  for (; i < lines.length && lines[i].trim() !== ""; i++) {
    const match = /^([A-Za-z-]+):\s*(.*)$/.exec(lines[i]);
    if (match) headers[match[1].toLowerCase()] = match[2].trim();
  }
  const from = headers["from"];
  const date = headers["date"];
  if (!from || !date) {
    throw new ConversationParseError(`An email is missing its "From" or "Date" line (message ${id}).`);
  }
  const timestamp = parseEmailDate(date);
  if (!timestamp) {
    throw new ConversationParseError(`Couldn't read the email date "${date}" (message ${id}).`);
  }
  return {
    id,
    sender: senderType(from),
    senderName: from,
    timestamp,
    channel,
    subject: headers["subject"],
    text: trimBlankLines(lines.slice(i)).join("\n"),
  };
}

export function parseEmailDate(date: string): string | null {
  const m = EMAIL_DATE.exec(date);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
  return `${m[3]}-${pad(month)}-${pad(Number(m[1]))}T${pad(Number(m[4]))}:${m[5]}`;
}

function parseChat(lines: string[], channel: Channel): Omit<Message, "id">[] {
  const messages: Omit<Message, "id">[] = [];
  for (const line of lines) {
    const m = CHAT_LINE.exec(line);
    if (m) {
      const [, day, month, year, hour, minute, second, name, text] = m;
      const time = second ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
      messages.push({
        sender: senderType(name),
        senderName: name.trim(),
        timestamp: `${year}-${month}-${day}T${time}`,
        channel,
        text,
      });
    } else if (messages.length > 0) {
      // A message that runs over several lines.
      messages[messages.length - 1].text += `\n${line}`;
    } else if (line.trim() !== "") {
      throw new ConversationParseError(`Couldn't read this line as a chat message: "${line.trim()}"`);
    }
  }
  return messages.map((msg) => ({ ...msg, text: msg.text.trim() }));
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
