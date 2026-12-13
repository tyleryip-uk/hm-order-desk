"use client";

/**
 * The order page, built in the browser so it includes the approvals saved there (prototype
 * only). The rules are in src/lib/approvals/log.ts (what may be approved) and src/lib/spec
 * (what an approval changes); this component only passes clicks to them and saves the result.
 */

import { useMemo, useRef, useState } from "react";
import { activeApprovals, approveField, approveNote, withdrawApproval, type LogEntry, type LogResult } from "@/lib/approvals/log";
import { buildOrderFromFiles, type OrderFiles } from "@/lib/orders/order";
import { orderPageView, savedAnnouncement } from "@/lib/orders/view";
import type { OrderSpec } from "@/lib/spec/types";
import { currentLog, newStamp, saveEntry, useSavedApprovals, useStaffName } from "../../saved-approvals";
import { SavedApprovalsStatus } from "../../saved-approvals-status";
import { OrderWorkspace, type ApprovalControls, type FocusRequest } from "./order-workspace";
import { SheetWriteSection } from "./sheet-write";

const NO_ENTRIES: LogEntry[] = [];

export function OrderView({ files }: { files: OrderFiles }) {
  const saved = useSavedApprovals();
  const [staffName, setStaffName] = useStaffName();
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const log = saved.logs[files.id] ?? NO_ENTRIES;
  const view = useMemo(() => orderPageView(buildOrderFromFiles(files, activeApprovals(log)), log), [files, log]);
  const { card } = view;

  /**
   * Runs one change against the latest saved log (another tab may have changed it), with
   * the order rebuilt from that log, then saves the new entry. Once saved, focus moves to
   * `then` (the same row's new control), so keyboard users don't lose their place.
   */
  const act = (change: (log: LogEntry[], spec: OrderSpec) => LogResult, then: FocusRequest) => {
    const latest = currentLog(files.id);
    const order = buildOrderFromFiles(files, activeApprovals(latest));
    if (!order.result.ok) return;
    const result = change(latest, order.result.spec);
    if (!result.ok) {
      setMessage({ text: result.problem, problem: true });
      if (staffName.trim() === "") nameRef.current?.focus();
      return;
    }
    const problem = saveEntry(files.id, result.entry);
    if (problem) {
      setMessage({ text: problem, problem: true });
      return;
    }
    setMessage({ text: `${savedAnnouncement(result.log, result.entry)}.`, problem: false });
    setFocusRequest(then);
  };

  const controls: ApprovalControls = {
    approveField: (field, value) =>
      act((l, spec) => approveField(l, spec, field, value, newStamp(staffName)), { key: field, target: "approved" }),
    approveNote: (key, text) => act((l, spec) => approveNote(l, spec, text, newStamp(staffName)), { key, target: "approved" }),
    withdraw: (key, approvalId) => act((l) => withdrawApproval(l, approvalId, newStamp(staffName)), { key, target: "action" }),
  };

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

      <SavedApprovalsStatus ready={saved.ready} problem={saved.problem} />

      {!view.error && (
        <div className="staff-name">
          <label htmlFor="staff-name">Your name (shown on every approval)</label>
          <input
            id="staff-name"
            ref={nameRef}
            type="text"
            autoComplete="name"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
          />
        </div>
      )}

      <p className={message?.problem ? "action-message action-problem" : "action-message"} role="status">
        {message?.text}
      </p>

      <OrderWorkspace
        view={view}
        controls={saved.ready ? controls : null}
        focusRequest={focusRequest}
        onFocusDone={() => setFocusRequest(null)}
        sheetSection={
          view.sheet && saved.ready ? (
            <SheetWriteSection orderId={files.id} sheet={view.sheet} staffName={staffName} focusName={() => nameRef.current?.focus()} />
          ) : null
        }
      />
    </>
  );
}
