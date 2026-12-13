"use client";

/**
 * The order page's field table, approval controls, history and conversation. Selecting a
 * field or note highlights its quotes in the messages. All the working-out is done in
 * src/lib/orders/view.ts; this component only keeps track of what's selected and passes
 * approval clicks up (the rules that check them are in src/lib/approvals/log.ts).
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ApprovedView, FieldRowView, HistoryItemView, MessageView, NoteView, OrderPageView, QuoteView, Selectable } from "@/lib/orders/view";
import { splitIntoSegments, type Highlight } from "@/lib/text/highlight";
import { ChaseDraftSection } from "./chase-draft";

const WIDE_SCREEN = "(min-width: 64rem)";

function goToMessage(messageId: string) {
  const el = document.getElementById(`msg-${messageId}`);
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  el.focus({ preventScroll: true });
}

/** Approval actions. Null until the saved approvals have been read, so nothing can be approved twice. */
export interface ApprovalControls {
  approveField: (field: string, value: string | number | null) => void;
  /** `key` is the note's key (e.g. "note-0"), so focus can return to it. */
  approveNote: (key: string, text: string) => void;
  /** `key` is the field or note the approval belongs to. */
  withdraw: (key: string, approvalId: string) => void;
}

/**
 * Where focus goes after a change is saved, so keyboard and screen-reader users stay in
 * the row they were working on:
 *   approved: the row's new "Approved by … Withdraw" line (its Withdraw button)
 *   action:   the row's Approve button (or "Approve choice")
 * If that control isn't there (e.g. approval can't help any more), focus goes to the
 * row's field name instead.
 */
export interface FocusRequest {
  key: string;
  target: "approved" | "action";
}

/** Marks a control as a place focus can be sent to (see FocusRequest). */
const focusMark = (key: string, target: FocusRequest["target"] | "row") => ({ "data-focus": `${key}:${target}` });

export function OrderWorkspace({
  view,
  controls,
  focusRequest,
  onFocusDone,
  sheetSection,
}: {
  view: OrderPageView;
  controls: ApprovalControls | null;
  focusRequest: FocusRequest | null;
  onFocusDone: () => void;
  /** "Write to sheet", shown after the notes. */
  sheetSection?: ReactNode;
}) {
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

  // After a save the row has re-rendered with its new control: move focus to it.
  useEffect(() => {
    if (!focusRequest) return;
    const find = (target: string) => document.querySelector<HTMLElement>(`[data-focus="${focusRequest.key}:${target}"]`);
    (find(focusRequest.target) ?? find("row"))?.focus();
    onFocusDone();
  }, [focusRequest, view, onFocusDone]);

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
          <FieldTable caption="Vanity unit" rows={view.product} selectedKey={selectedKey} onToggle={toggle} onClear={clear} controls={controls} />
        )}
        {view.details.length > 0 && (
          <FieldTable caption="Order details" rows={view.details} selectedKey={selectedKey} onToggle={toggle} onClear={clear} controls={controls} />
        )}
        {!view.error && (
          <Notes notes={view.notes} sheetNotes={view.sheetNotes} selectedKey={selectedKey} onToggle={toggle} onClear={clear} controls={controls} />
        )}
        {sheetSection}
        {view.chase && <ChaseDraftSection chase={view.chase} />}
        <History items={view.history} />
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

type SelectProps = { selectedKey: string | null; onToggle: (key: string) => void; onClear: () => void; controls: ApprovalControls | null };

function FieldTable({ caption, rows, selectedKey, onToggle, onClear, controls }: { caption: string; rows: FieldRowView[] } & SelectProps) {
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
            <FieldRow key={row.key} row={row} isSelected={isSelected} onToggle={onToggle} onClear={onClear} controls={controls} />
          );
        })}
      </tbody>
    </table>
  );
}

function FieldRow({
  row,
  isSelected,
  onToggle,
  onClear,
  controls,
}: {
  row: FieldRowView;
  isSelected: boolean;
  onToggle: (key: string) => void;
  onClear: () => void;
  controls: ApprovalControls | null;
}) {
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
            {...focusMark(row.key, "row")}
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
          {/* Keyed by kind so a withdrawn choice starts again with nothing picked. */}
          <FieldAction key={row.action.kind} row={row} controls={controls} />
          <Approved itemKey={row.key} itemLabel={row.label} approved={row.approved} controls={controls} />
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

function Notes({ notes, sheetNotes, selectedKey, onToggle, onClear, controls }: { notes: NoteView[]; sheetNotes: string } & SelectProps) {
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
                  {...focusMark(note.key, "row")}
                >
                  {note.label}
                </button>{" "}
                <span className={`status ${note.verified ? "status-confirmed" : "status-unverified"}`}>{note.statusLabel}</span>
                {note.customerQuotes.length > 0 && (
                  <ul className="note-quotes">
                    {note.customerQuotes.map((q, i) => (
                      <li key={`${q.messageId}-${i}`}>
                        <q>{q.quote}</q>{" "}
                        <span className="quote-source">
                          {q.senderLabel}, {q.timeLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {note.canApprove && controls && (
                  <div className="approve-controls">
                    <p className="secondary">Approving adds this exact text to the sheet&apos;s Notes column. It stays marked unverified.</p>
                    <button
                      type="button"
                      className="approve-button"
                      onClick={() => controls.approveNote(note.key, note.text)}
                      {...focusMark(note.key, "action")}
                    >
                      Approve this exact text for the sheet
                    </button>
                  </div>
                )}
                <Approved itemKey={note.key} itemLabel="this note" approved={note.approved} controls={controls} />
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

/** Approve, or choose one of the candidates, or why approval can't help. */
function FieldAction({ row, controls }: { row: FieldRowView; controls: ApprovalControls | null }) {
  const [choice, setChoice] = useState<string | null>(null);
  const [showChooseFirst, setShowChooseFirst] = useState(false);
  const firstOption = useRef<HTMLInputElement>(null);
  const action = row.action;

  if (action.kind === "none") return action.reason ? <p className="cant-approve">{action.reason}</p> : null;
  if (!controls) return null;

  if (action.kind === "approve") {
    return (
      <div className="approve-controls">
        <button
          type="button"
          className="approve-button"
          onClick={() => controls.approveField(row.key, action.value)}
          {...focusMark(row.key, "action")}
        >
          {action.buttonLabel}
        </button>
      </div>
    );
  }

  const groupName = `choose-${row.key}`;
  const messageId = `choose-first-${row.key}`;
  const approveChoice = () => {
    const picked = action.options.find((o) => String(o.value) === choice);
    if (!picked) {
      // Nothing picked: say so beside the options and take the user to the first one.
      setShowChooseFirst(true);
      firstOption.current?.focus();
      return;
    }
    controls.approveField(row.key, picked.value);
  };

  return (
    <fieldset className="approve-controls choose" aria-describedby={showChooseFirst ? messageId : undefined}>
      <legend>Choose the {row.label.toLowerCase()} the customer meant</legend>
      {action.options.map((o, i) => (
        <label key={String(o.value)} className="choice">
          <input
            ref={i === 0 ? firstOption : undefined}
            type="radio"
            name={groupName}
            value={String(o.value)}
            checked={choice === String(o.value)}
            onChange={() => {
              setChoice(String(o.value));
              setShowChooseFirst(false);
            }}
          />{" "}
          {o.label}
        </label>
      ))}
      <p id={messageId} className="choose-first" role="alert">
        {showChooseFirst ? action.chooseFirstMessage : null}
      </p>
      <button type="button" className="approve-button" onClick={approveChoice} {...focusMark(row.key, "action")}>
        Approve choice
      </button>
    </fieldset>
  );
}

/**
 * "Approved by Priya, …" with a Withdraw button. After approving, focus lands on the
 * Withdraw button; its name says what it withdraws, and the line is read as its description.
 */
function Approved({
  itemKey,
  itemLabel,
  approved,
  controls,
}: {
  itemKey: string;
  itemLabel: string;
  approved: ApprovedView | null;
  controls: ApprovalControls | null;
}) {
  if (!approved) return null;
  const { approvalId } = approved;
  const labelId = `approved-${itemKey}`;
  return (
    <p className="approved">
      <span id={labelId}>{approved.label}</span>
      {approvalId && controls ? (
        <>
          {" "}
          <button
            type="button"
            className="link-button"
            aria-label={`Withdraw approval of ${itemLabel}`}
            aria-describedby={labelId}
            onClick={() => controls.withdraw(itemKey, approvalId)}
            {...focusMark(itemKey, "approved")}
          >
            Withdraw
          </button>
        </>
      ) : null}
    </p>
  );
}

function History({ items }: { items: HistoryItemView[] }) {
  return (
    <div className="history">
      <h3>Approval history</h3>
      {items.length === 0 ? (
        <p>No approvals yet.</p>
      ) : (
        <ol className="history-list">
          {items.map((item) => (
            <li key={item.id}>
              <p>
                <strong>{item.text}</strong>
                {item.state && <span className="history-state"> · {item.state}</span>}
              </p>
              <p className="secondary">{item.byLine}</p>
              {item.reviewed.length > 0 && (
                <details>
                  <summary>What was checked</summary>
                  <ul>
                    {item.reviewed.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
      <p className="secondary">
        Approvals are never changed or deleted: withdrawing one adds a new entry here. (In this prototype, Reset demo clears
        them all.)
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
