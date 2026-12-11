/**
 * The sample orders shown in the prototype: fictional conversations in data/conversations,
 * each with Claude's reply recorded by `npm run record-fixtures` in data/recorded-replies.
 * Pages use these recorded replies, so opening a page never calls the live API.
 */

export const SAMPLE_ORDERS = [
  { id: "emma-clarke", short: "emma", conversationFile: "01_emma-clarke_email.txt" },
  { id: "raj-patel", short: "raj", conversationFile: "02_raj-patel_whatsapp.txt" },
  { id: "sophie-turner", short: "sophie", conversationFile: "03_sophie-turner_email.txt" },
  { id: "daniel-okafor", short: "daniel", conversationFile: "04_daniel-okafor_instagram-and-email.txt" },
] as const;

export type SampleOrder = (typeof SAMPLE_ORDERS)[number];
export type SampleName = SampleOrder["short"];

export const CONVERSATIONS_DIR = "data/conversations";
export const RECORDED_REPLIES_DIR = "data/recorded-replies";

export const replyFile = (name: SampleName) => `${name}.json`;
