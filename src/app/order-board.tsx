"use client";

/**
 * The order board, built in the browser so it includes the approvals saved there
 * (prototype only). All the working-out is in src/lib/orders/board.ts.
 */

import Link from "next/link";
import { useMemo } from "react";
import { activeApprovals } from "@/lib/approvals/log";
import { ACTION_GROUPS, ACTION_GROUP_LABELS, boardCard, sortBoard, unverifiedNotesLabel } from "@/lib/orders/board";
import { buildOrderFromFiles, type OrderFiles } from "@/lib/orders/order";
import { useSavedApprovals } from "./saved-approvals";
import { SavedApprovalsStatus } from "./saved-approvals-status";

export function OrderBoard({ orders }: { orders: OrderFiles[] }) {
  const saved = useSavedApprovals();
  const cards = useMemo(
    () => sortBoard(orders.map((files) => boardCard(buildOrderFromFiles(files, activeApprovals(saved.logs[files.id] ?? []))))),
    [orders, saved.logs],
  );
  const groups = ACTION_GROUPS.map((group) => ({ group, cards: cards.filter((c) => c.group === group) })).filter(
    (g) => g.cards.length > 0,
  );

  return (
    <>
      <SavedApprovalsStatus ready={saved.ready} problem={saved.problem} />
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
    </>
  );
}
