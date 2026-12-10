import type { Channel, Sender } from "@/lib/spec/types";

export interface Message {
  /** "m1", "m2", … in the order the messages appear. */
  id: string;
  sender: Sender;
  /** Display name, email address or handle as it appears in the source. */
  senderName: string;
  /** "YYYY-MM-DDTHH:mm" or "YYYY-MM-DDTHH:mm:ss", UK local time as written. */
  timestamp: string;
  channel: Channel;
  /** Email subject line, if any. */
  subject?: string;
  /** The message body. Evidence quotes are checked against this. */
  text: string;
}

export interface Conversation {
  /** From the file header, if present. */
  customer: string | null;
  /** First contact channel, from the file header or the first message. */
  channel: Channel | null;
  messages: Message[];
}
