"use client";

/**
 * "Draft a message to the customer": the draft from src/lib/chase, in an editable box with a
 * Copy button. The app never sends it: staff copy it, check it and send it themselves.
 *
 * Staff edits stay until they switch channel (asked first) or start again. If an approval
 * changes the draft while it's being edited, the edits are kept and staff are told.
 */

import { useState } from "react";
import { DRAFT_CHANNELS, type ChaseDraft, type DraftChannel } from "@/lib/chase/draft";
import type { ChaseView } from "@/lib/orders/view";

interface Edits {
  subject: string | null;
  body: string;
  /** The draft the edits started from, to tell if the order has changed since. */
  base: ChaseDraft;
}

const sameDraft = (a: ChaseDraft, b: ChaseDraft) => a.subject === b.subject && a.body === b.body;

export function ChaseDraftSection({ chase }: { chase: ChaseView }) {
  return (
    <section className="chase" aria-labelledby="chase-heading">
      <h3 id="chase-heading">Draft a message to the customer</h3>
      {chase.kind === "none" ? <p>{chase.message}</p> : <DraftEditor chase={chase} />}
    </section>
  );
}

function DraftEditor({ chase }: { chase: Extract<ChaseView, { kind: "draft" }> }) {
  const [channel, setChannel] = useState<DraftChannel>(chase.defaultChannel);
  const [edits, setEdits] = useState<Edits | null>(null);
  const [copyMessage, setCopyMessage] = useState<{ text: string; problem: boolean } | null>(null);

  const generated = chase.drafts[channel];
  const subject = edits ? edits.subject : generated.subject;
  const body = edits ? edits.body : generated.body;
  const outdated = edits !== null && !sameDraft(edits.base, generated);

  const edit = (change: Partial<Pick<Edits, "subject" | "body">>) => {
    setEdits({ subject, body, base: edits?.base ?? generated, ...change });
    setCopyMessage(null);
  };

  const switchChannel = (next: DraftChannel) => {
    if (next === channel) return;
    if (edits && !window.confirm(`Switch to ${next}? Your changes to this draft will be lost.`)) return;
    setChannel(next);
    setEdits(null);
    setCopyMessage(null);
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyMessage({ text: `${what} copied. Paste it into ${channel} and send it yourself.`, problem: false });
    } catch {
      setCopyMessage({ text: `Couldn't copy the ${what.toLowerCase()}. Select the text and copy it yourself.`, problem: true });
    }
  };

  return (
    <>
      <p className="hint">
        Asks about: {chase.asksAbout}. The app never sends this: check it, copy it and send it yourself.
      </p>

      <fieldset className="chase-channel">
        <legend>Write it for</legend>
        {DRAFT_CHANNELS.map((c) => (
          <label key={c} className="choice">
            <input type="radio" name="chase-channel" value={c} checked={channel === c} onChange={() => switchChannel(c)} /> {c}
            {c === chase.defaultChannel && <span className="secondary"> (customer&apos;s latest channel)</span>}
          </label>
        ))}
      </fieldset>

      {outdated && (
        <div className="chase-outdated" role="status">
          <p>The order has changed since you started editing, so this draft may ask the wrong things.</p>
          <button type="button" className="link-button" onClick={() => setEdits(null)}>
            Start again from the new draft
          </button>
        </div>
      )}

      {subject !== null && (
        <div className="chase-subject">
          <label htmlFor="chase-subject">Subject</label>
          <input id="chase-subject" type="text" value={subject} onChange={(e) => edit({ subject: e.target.value })} />
          <button type="button" className="link-button" onClick={() => copy(subject, "Subject")}>
            Copy subject
          </button>
        </div>
      )}

      <label htmlFor="chase-body">Message (you can edit it)</label>
      <textarea id="chase-body" className="chase-body" rows={12} value={body} onChange={(e) => edit({ body: e.target.value })} />

      <div className="chase-actions">
        <button type="button" className="approve-button" onClick={() => copy(body, "Message")}>
          Copy
        </button>
        {edits && !outdated && (
          <button type="button" className="link-button" onClick={() => setEdits(null)}>
            Undo my changes
          </button>
        )}
      </div>
      <p className={`action-message chase-copy${copyMessage?.problem ? " action-problem" : ""}`} role="status">
        {copyMessage?.text}
      </p>
    </>
  );
}
