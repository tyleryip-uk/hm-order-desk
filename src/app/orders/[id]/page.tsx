import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadSampleOrder, sampleOrderIds } from "@/lib/orders/load";
import { orderPageView } from "@/lib/orders/view";
import { OrderWorkspace } from "./order-workspace";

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
  const order = loadSampleOrder(id);
  if (!order) notFound();
  const view = orderPageView(order);
  const { card } = view;

  return (
    <>
      <h1>{card.customer}</h1>
      <p className="order-summary">
        <span className={`group-tag group-${card.group}`}>{card.groupLabel}</span> {card.summary}
      </p>
      <dl className="order-facts">
        <div>
          <dt>First contact</dt>
          <dd>{card.channel}</dd>
        </div>
        <div>
          <dt>Last customer message</dt>
          <dd>{card.lastCustomerMessageLabel}</dd>
        </div>
        <div>
          <dt>Read by</dt>
          <dd>{view.model ? `Claude (${view.model}), from a saved answer` : "Not read yet"}</dd>
        </div>
      </dl>

      {view.error && (
        <div className="error-box">
          <h2>Claude&apos;s answer couldn&apos;t be used</h2>
          <p>{view.error}</p>
        </div>
      )}

      <OrderWorkspace view={view} />
    </>
  );
}
