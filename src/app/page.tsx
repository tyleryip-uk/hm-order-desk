import { loadSampleOrderFiles } from "@/lib/orders/load";
import { OrderBoard } from "./order-board";

export default function OrderBoardPage() {
  return (
    <div className="page">
      <h1>Orders</h1>
      <p className="lead">
        Orders that need a staff check come first, then orders waiting on the customer, then orders ready to quote.
        Newest customer message first in each group.
      </p>
      <OrderBoard orders={loadSampleOrderFiles()} />
    </div>
  );
}
