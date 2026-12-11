/** Test helper: the sample orders, built from data/ the same way the pages build them. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildOrder, type Order } from "@/lib/orders/order";
import { CONVERSATIONS_DIR, RECORDED_REPLIES_DIR, replyFile, SAMPLE_ORDERS, type SampleName } from "@/lib/orders/samples";
import type { Approval } from "@/lib/spec/types";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

export function sampleOrder(name: SampleName, approvals: Approval[] = []): Order {
  const sample = SAMPLE_ORDERS.find((o) => o.short === name)!;
  return buildOrder(
    sample.id,
    read(join(CONVERSATIONS_DIR, sample.conversationFile)),
    read(join(RECORDED_REPLIES_DIR, replyFile(name))),
    approvals,
  );
}

export const sampleOrders = (): Order[] => SAMPLE_ORDERS.map((o) => sampleOrder(o.short));
