"use client";

/**
 * The order page's field table and conversation. Selecting a field or note highlights its
 * quotes in the messages. All the working-out is done in src/lib/orders/view.ts; this
 * component only keeps track of what's selected.
 */

import { useEffect, useState } from "react";
import type { FieldRowView, MessageView, NoteView, OrderPageView, QuoteView, Selectable } from "@/lib/orders/view";
import { splitIntoSegments, type Highlight } from "@/lib/text/highlight";

const WIDE_SCREEN = "(min-width: 64rem)";

function goToMessage(messageId: string) {
  const el = document.getElementById(`msg-${messageId}`);
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  el.focus({ preventScroll: true });
}

export function OrderWorkspace({ view }: { view: OrderPageView }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const items: Selectable[] = [...view.product, ...view.details, ...view.notes];
  const selected = items.find((i) => i.key === selectedKey) ?? null;

  // On wide screens the conversation sits beside the table: bring the first quote into view.
  // On narrow screens the page doesn't jump; "Go to message" links do that instead.
  useEffect(() => {
    if (!selected || !window.matchMedia(WIDE_SCREEN).matches) return;
    const first = view.messages.find((m) => selected.highlights[m.id]?.length);
    document.getElementById(`msg-${first?.id}`)?.scrollIntoView({ block: "nearest" });
  }, [selected, view.messages]);

  const toggle = (key: string) => setSelectedKey((current) => (current === key ? null : key));
  const clear = () => setSelectedKey(null);

  return (
    <div className="workspace">
      <section className="spec" aria-labelledby="spec-heading">
        <h2 id="spec-heading">Order spec</h2>
        {view.product.length > 0 && (
          <p className="hint">Select a field to see the customer&apos;s own words in the conversation.</p>
        )}
        {view.product.length > 0 && (
          <FieldTable caption="Vanity unit" rows={view.product} selectedKey={selectedKey} onToggle={toggle} onClear={clear} />
        )}
        {view.details.length > 0 && (
          <FieldTable caption="Order details" rows={view.details} selectedKey={selectedKey} onToggle={toggle} onClear={clear} />
        )}
        {!view.error && (
          <Notes notes={view.notes} sheetNotes={view.sheetNotes} selectedKey={selectedKey} onToggle={toggle} onClear={clear} />
        )}
      </section>

      <section className="conversation" aria-labelledby="conversation-heading" tabIndex={0}>
        <h2 id="conversation-heading">Conversation</h2>
        {view.messages.length === 0 ? (
          <p>No messages.</p>
        ) : (
          <ol className="messages">
            {view.messages.map((m) => (
              <Message key={m.id} message={m} highlights={selected?.highlights[m.id] ?? []} selectedLabel={selected?.label} />
            ))}
          </ol>
        )}
      </section>

      <div className="visually-hidden" aria-live="polite">
        {selected ? selected.announcement : ""}
      </div>
    </div>
  );
}

type SelectProps = { selectedKey: string | null; onToggle: (key: string) => void; onClear: () => void };

function FieldTable({ caption, rows, selectedKey, onToggle, onClear }: { caption: string; rows: FieldRowView[] } & SelectProps) {
  return (
    <table className="fields">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Field</th>
          <th scope="col">Choice</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const isSelected = row.key === selectedKey;
          return (
            <FieldRow key={row.key} row={row} isSelected={isSelected} onToggle={onToggle} onClear={onClear} />
          );
        })}
      </tbody>
    </table>
  );
}

function FieldRow({ row, isSelected, onToggle, onClear }: { row: FieldRowView; isSelected: boolean; onToggle: (key: string) => void; onClear: () => void }) {
  const detailsId = `quotes-${row.key}`;
  return (
    <>
      <tr className={isSelected ? "selected" : undefined}>
        <th scope="row">
          <button
            type="button"
            className="select-button"
            aria-pressed={isSelected}
            aria-controls={isSelected ? detailsId : undefined}
            onClick={() => onToggle(row.key)}
          >
            {row.label}
          </button>
        </th>
        <td>
          <span className={row.given ? undefined : "not-given"}>{row.valueText}</span>
          {row.earlier.length > 0 && <p className="secondary">Earlier: {row.earlier.join("; ")}</p>}
          {row.candidates.length > 0 && <p className="secondary">Could be: {row.candidates.join(" or ")}</p>}
          {row.status !== "confirmed" && row.problems.length > 0 && (
            <ul className="problems">
              {row.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </td>
        <td className="status-cell">
          <span className={`status status-${row.status}`}>{row.statusLabel}</span>
        </td>
      </tr>
      {isSelected && (
        <tr className="quotes-row">
          <td colSpan={3} id={detailsId}>
            <QuoteList item={row} onClear={onClear} />
          </td>
        </tr>
      )}
    </>
  );
}

function Notes({ notes, sheetNotes, selectedKey, onToggle, onClear }: { notes: NoteView[]; sheetNotes: string } & SelectProps) {
  return (
    <div className="notes">
      <h3>Notes</h3>
      {notes.length === 0 ? (
        <p>No notes.</p>
      ) : (
        <ul className="note-list">
          {notes.map((note) => {
            const isSelected = note.key === selectedKey;
            const detailsId = `quotes-${note.key}`;
            return (
              <li key={note.key} className={isSelected ? "selected" : undefined}>
                <button
                  type="button"
                  className="select-button"
                  aria-pressed={isSelected}
                  aria-controls={isSelected ? detailsId : undefined}
                  onClick={() => onToggle(note.key)}
                >
                  {note.label}
                </button>{" "}
                <span className={`status ${note.verified ? "status-confirmed" : "status-unverified"}`}>{note.statusLabel}</span>
                {isSelected && (
                  <div id={detailsId}>
                    <QuoteList item={note} onClear={onClear} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="sheet-notes">
        <strong>Notes column in the sheet:</strong> {sheetNotes === "" ? "nothing" : `“${sheetNotes}”`}
      </p>
    </div>
  );
}

function QuoteList({ item, onClear }: { item: Selectable; onClear: () => void }) {
  return (
    <div className="quote-list">
      {item.quotes.length === 0 ? (
        <p>No quotes: the customer hasn&apos;t said anything about this yet.</p>
      ) : (
        <ul>
          {item.quotes.map((q, i) => (
            <QuoteItem key={`${q.messageId}-${i}`} quote={q} />
          ))}
        </ul>
      )}
      <button type="button" className="link-button" onClick={onClear}>
        Clear highlights
      </button>
    </div>
  );
}

function QuoteItem({ quote: q }: { quote: QuoteView }) {
  return (
    <li className={q.kind === "earlier" ? "quote-earlier" : undefined}>
      {q.kind === "earlier" && <span className="quote-tag">Earlier choice{q.earlierValue ? ` (${q.earlierValue})` : ""}: </span>}
      <q>{q.quote}</q>
      <span className="quote-source">
        {" "}
        {q.senderLabel} ({q.senderIsCustomer ? "customer" : "staff"}), {q.timeLabel}
      </span>
      {q.found ? (
        <>
          {" "}
          <a
            href={`#msg-${q.messageId}`}
            onClick={(e) => {
              e.preventDefault();
              goToMessage(q.messageId);
            }}
          >
            Go to message
          </a>
        </>
      ) : (
        <span className="quote-missing"> Not found in the conversation.{q.problem ? ` ${q.problem}` : ""}</span>
      )}
    </li>
  );
}

function Message({ message: m, highlights, selectedLabel }: { message: MessageView; highlights: Highlight[]; selectedLabel?: string }) {
  const segments = splitIntoSegments(m.text, highlights);
  const hasCurrent = highlights.some((h) => h.kind === "current");
  const hasEarlier = highlights.some((h) => h.kind === "earlier");
  return (
    <li>
      <article
        id={`msg-${m.id}`}
        tabIndex={-1}
        aria-labelledby={`msg-${m.id}-from`}
        className={`message ${m.senderIsCustomer ? "from-customer" : "from-staff"}${highlights.length ? " has-highlight" : ""}`}
      >
        <header id={`msg-${m.id}-from`} className="message-header">
          <strong>{m.senderLabel}</strong> <span className="sender-role">{m.senderIsCustomer ? "Customer" : "Staff"}</span>
          <span className="message-meta">
            {m.timeLabel} · {m.channel}
          </span>
        </header>
        {(hasCurrent || hasEarlier) && (
          <p className="message-tag">
            Quoted for {selectedLabel}
            {hasEarlier && !hasCurrent ? " (earlier choice)" : hasEarlier ? " (latest and earlier choice)" : ""}
          </p>
        )}
        {m.subject && <p className="message-subject">Subject: {m.subject}</p>}
        <p className="message-text">
          {segments.map((s, i) =>
            s.kind ? (
              <mark key={i} className={`hl hl-${s.kind}`}>
                <span className="visually-hidden">{s.kind === "earlier" ? "Earlier choice, quote starts: " : "Quote starts: "}</span>
                {s.text}
                <span className="visually-hidden"> Quote ends.</span>
              </mark>
            ) : (
              <span key={i}>{s.text}</span>
            ),
          )}
        </p>
      </article>
    </li>
  );
}
