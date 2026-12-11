import Link from "next/link";
import { ACTION_GROUPS, ACTION_GROUP_LABELS, boardCard, sortBoard, unverifiedNotesLabel } from "@/lib/orders/board";
import { loadSampleOrders } from "@/lib/orders/load";

export default function OrderBoard() {
  const cards = sortBoard(loadSampleOrders().map(boardCard));
  const groups = ACTION_GROUPS.map((group) => ({ group, cards: cards.filter((c) => c.group === group) })).filter(
    (g) => g.cards.length > 0,
  );

  return (
    <div className="page">
      <h1>Orders</h1>
      <p className="lead">
        Orders that need a staff check come first, then orders waiting on the customer, then orders ready to quote.
        Newest customer message first in each group.
      </p>

      {groups.map(({ group, cards }) => (
        <section key={group} aria-labelledby={`group-${group}`} className="board-group">
          <h2 id={`group-${group}`}>
            {ACTION_GROUP_LABELS[group]} ({cards.length})
          </h2>
          <ul className="cards">
            {cards.map((card) => (
              <li key={card.id} className={`card card-${card.group}`}>
                <h3>
                  <Link href={`/orders/${card.id}`} className="card-link">
                    {card.customer}
                  </Link>
                </h3>
                <p className="card-summary">{card.summary}</p>
                <dl className="card-facts">
                  <div>
                    <dt>First contact</dt>
                    <dd>{card.channel}</dd>
                  </div>
                  <div>
                    <dt>Last customer message</dt>
                    <dd>{card.lastCustomerMessageLabel}</dd>
                  </div>
                </dl>
                {card.unverifiedNotes > 0 && (
                  <p className="card-warning">
                    <span aria-hidden="true">⚠ </span>
                    {unverifiedNotesLabel(card.unverifiedNotes)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
