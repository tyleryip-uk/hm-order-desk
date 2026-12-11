import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadSampleOrder, loadSampleOrderFilesById, sampleOrderIds } from "@/lib/orders/load";
import { OrderView } from "./order-view";

type Props = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return sampleOrderIds().map((id) => ({ id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const order = loadSampleOrder(id);
  return { title: `${order?.conversation.customer ?? "Order"} · Order Desk` };
}

/**
 * The order id is read inside <Suspense> (Next.js 16): the back link shows straight away,
 * and the order itself streams in.
 */
export default function OrderPage({ params }: Props) {
  return (
    <div className="page page-wide">
      <p>
        <Link href="/" className="back-link">
          <span aria-hidden="true">← </span>All orders
        </Link>
      </p>
      <Suspense fallback={<p>Loading the order…</p>}>
        <OrderContent params={params} />
      </Suspense>
    </div>
  );
}

async function OrderContent({ params }: Props) {
  const { id } = await params;
  const files = loadSampleOrderFilesById(id);
  if (!files) notFound();
  return <OrderView files={files} />;
}
