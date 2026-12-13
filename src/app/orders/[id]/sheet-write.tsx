"use client";

/**
 * "Write to sheet" for Ready to quote orders: a preview of the exact row, in the sheet's
 * column order, then "Add this row to the sheet" (or a CSV download if the sheet isn't set up).
 * Nothing is written until the person confirms the preview. The server rebuilds the row and
 * refuses if it isn't exactly what was shown (see src/lib/sheet/write.ts).
 */

import { useEffect, useState } from "react";
import { formatApprovalTime } from "@/lib/spec/labels";
import type { SheetView } from "@/lib/orders/view";
import type { SheetStatus } from "@/lib/sheet/config";
import { csvFileName, sheetRowCsv } from "@/lib/sheet/csv";
import { CONFIRM_YEAR_FIRST } from "@/lib/sheet/delivery-week";
import type { SheetResponse } from "@/lib/sheet/write";
import { currentLog, recordSheetWrite, useSheetWrites } from "../../saved-approvals";

type Check =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "done"; sheetOrderId: string; sameCustomer: string[] }
  /** The server found this order already in the sheet: nothing more can be added. */
  | { state: "already"; sheetOrderId: string | null }
  | { state: "problem"; text: string };

/** The check's result as a Check state. */
function checkState(result: SheetResponse): Check {
  if (result.ok) return { state: "done", sheetOrderId: result.sheetOrderId, sameCustomer: result.sameCustomer };
  if (result.alreadyInSheet) return { state: "already", sheetOrderId: result.alreadyInSheet.sheetOrderId };
  return { state: "problem", text: result.problem };
}

/** "Already in the sheet as HM-2026-0001" (or without the ID if that row has none). */
export function alreadyInSheetText(sheetOrderId: string | null): string {
  return sheetOrderId ? `Already in the sheet as ${sheetOrderId}` : "Already in the sheet";
}

export const SHEET_TEXT = {
  heading: "Write to sheet",
  notSetUp: "The Google Sheet isn't set up here, so you can download this row as a CSV file and add it to the sheet yourself. Order ID is left blank: give it the next number in the sheet.",
  cantCheckSetup: "Couldn't check whether the Google Sheet is set up.",
  needName: "Please enter your name first, so the sheet record shows who added it.",
  unreadableReply: "The Order Desk didn't get a proper answer. Nothing may have been added: check the sheet before trying again.",
} as const;

async function postSheet(body: object): Promise<SheetResponse> {
  try {
    const res = await fetch("/api/sheet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return (await res.json()) as SheetResponse;
  } catch {
    return { ok: false, problem: SHEET_TEXT.unreadableReply };
  }
}

export function SheetWriteSection({
  orderId,
  sheet,
  staffName,
  focusName,
}: {
  orderId: string;
  sheet: SheetView;
  staffName: string;
  focusName: () => void;
}) {
  const written = useSheetWrites()[orderId];
  return (
    <section className="sheet-write" aria-labelledby="sheet-heading">
      <h3 id="sheet-heading">{SHEET_TEXT.heading}</h3>
      {written ? (
        <p className="approved">
          Added to the sheet as <strong>{written.sheetOrderId}</strong> by {written.writtenBy}, {formatApprovalTime(written.writtenAt)}.
        </p>
      ) : sheet.kind === "not-ready" ? (
        <p>{sheet.message}</p>
      ) : (
        <Preview orderId={orderId} sheet={sheet} staffName={staffName} focusName={focusName} />
      )}
    </section>
  );
}

function Preview({
  orderId,
  sheet,
  staffName,
  focusName,
}: {
  orderId: string;
  sheet: Extract<SheetView, { kind: "row" }>;
  staffName: string;
  focusName: () => void;
}) {
  const [status, setStatus] = useState<SheetStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [yearConfirmed, setYearConfirmed] = useState(false);
  const [check, setCheck] = useState<Check>({ state: "idle" });
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/sheet", { cache: "no-store" })
      .then((res) => res.json() as Promise<SheetStatus>)
      .catch((): SheetStatus => ({ configured: false, problem: SHEET_TEXT.cantCheckSetup }))
      .then((s) => {
        if (!cancelled) setStatus(s);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const request = (mode: "check" | "write") => ({ mode, orderId, log: currentLog(orderId), preview: sheet.cells, yearConfirmed });

  const openPreview = async () => {
    setOpen(true);
    setMessage(null);
    if (!status?.configured) return;
    setCheck({ state: "checking" });
    const result = await postSheet(request("check"));
    setCheck(checkState(result));
  };

  const yearMissing = sheet.yearToConfirm !== null && !yearConfirmed;

  const add = async () => {
    if (staffName.trim() === "") {
      setMessage(SHEET_TEXT.needName);
      focusName();
      return;
    }
    if (yearMissing) {
      setMessage(CONFIRM_YEAR_FIRST);
      return;
    }
    setWriting(true);
    setMessage(null);
    const result = await postSheet(request("write"));
    setWriting(false);
    if (!result.ok && result.alreadyInSheet) {
      // Someone added it since the check: show it at the top, like the check would have.
      setCheck(checkState(result));
      return;
    }
    if (!result.ok) {
      setMessage(result.problem);
      return;
    }
    const saved = recordSheetWrite(orderId, { sheetOrderId: result.sheetOrderId, writtenBy: staffName.trim(), writtenAt: new Date().toISOString() });
    if (!saved) setMessage(`Added to the sheet as ${result.sheetOrderId}, but this browser couldn't save a note of it.`);
  };

  const download = () => {
    if (yearMissing) {
      setMessage(CONFIRM_YEAR_FIRST);
      return;
    }
    // The byte order mark lets Excel read the £ sign correctly.
    const blob = new Blob(["﻿", sheetRowCsv(sheet.cells)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFileName(orderId);
    a.click();
    URL.revokeObjectURL(url);
    setMessage("CSV downloaded. Add the row to the sheet yourself and give it an Order ID.");
  };

  if (!open) {
    return (
      <>
        <p className="hint">Check the row before anything is added. Nothing is written until you confirm.</p>
        <button type="button" className="approve-button" onClick={openPreview} disabled={status === null}>
          {status === null ? "Checking the sheet set-up…" : "Write to sheet"}
        </button>
      </>
    );
  }

  return (
    <>
      {check.state === "already" && (
        <p className="sheet-already">
          <strong>{alreadyInSheetText(check.sheetOrderId)}</strong>. Nothing more will be added for this order.
        </p>
      )}
      <table className="fields sheet-preview">
        <caption>Row for the sheet: check every value</caption>
        <thead>
          <tr>
            <th scope="col">Column</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {sheet.columns.map((c) => (
            <tr key={c.name}>
              <th scope="row">{c.name}</th>
              <td>
                <CellValue name={c.name} value={c.value} yearToConfirm={sheet.yearToConfirm} check={check} />
                {c.name === "Notes" && sheet.noteSources.length > 0 && (
                  <ul className="note-quotes">
                    {sheet.noteSources.map((n) => (
                      <li key={n.text}>
                        <strong>{n.text}</strong>: {n.sources.length > 0 ? n.sources.join("; ") : "no customer quote"}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {sheet.warnings.length > 0 && (
        <ul className="problems">
          {sheet.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      {sheet.yearToConfirm !== null && (
        <label className="choice confirm-year">
          <input type="checkbox" checked={yearConfirmed} onChange={(e) => setYearConfirmed(e.target.checked)} /> The delivery year{" "}
          {sheet.yearToConfirm.year} is right ({sheet.yearToConfirm.reason})
        </label>
      )}

      {status?.configured ? (
        <>
          {check.state === "problem" && <p className="action-message action-problem">{check.text}</p>}
          {check.state === "done" && check.sameCustomer.length > 0 && (
            <p className="sheet-warning">
              The sheet already has {check.sameCustomer.length === 1 ? "a row" : "rows"} for this customer ({check.sameCustomer.join(", ")}). Adding
              this one makes a new row; it doesn&apos;t change the existing one.
            </p>
          )}
          <div className="chase-actions">
            {check.state !== "already" && (
              <button type="button" className="approve-button" onClick={add} disabled={writing || check.state === "checking"}>
                {writing ? "Adding…" : "Add this row to the sheet"}
              </button>
            )}
            <button type="button" className="link-button" onClick={() => setOpen(false)}>
              Close preview
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="sheet-warning">{SHEET_TEXT.notSetUp}</p>
          <div className="chase-actions">
            <button type="button" className="approve-button" onClick={download}>
              Download CSV
            </button>
            <button type="button" className="link-button" onClick={() => setOpen(false)}>
              Close preview
            </button>
          </div>
        </>
      )}
      <p className="action-message sheet-message" role="status">
        {message}
      </p>
    </>
  );
}

/** One preview cell: "(blank)" for empty, the Order ID it will get, and a year to confirm marked. */
function CellValue({
  name,
  value,
  yearToConfirm,
  check,
}: {
  name: string;
  value: string;
  yearToConfirm: { year: number; reason: string } | null;
  check: Check;
}) {
  if (name === "Order ID") {
    if (check.state === "already") return <span>{check.sheetOrderId ?? "(blank in the sheet)"} <span className="secondary">(already in the sheet)</span></span>;
    if (check.state === "done") return <span>{check.sheetOrderId} <span className="secondary">(next number in the sheet, confirmed when added)</span></span>;
    if (check.state === "checking") return <span className="secondary">Checking the sheet…</span>;
    return <span className="not-given">(blank: given when added to the sheet)</span>;
  }
  if (value === "") return <span className="not-given">(blank)</span>;
  if (name === "Delivery week" && yearToConfirm !== null && value.endsWith(` ${yearToConfirm.year}`)) {
    return (
      <span>
        {value.slice(0, -String(yearToConfirm.year).length)}
        <mark className="assumed-year">{yearToConfirm.year}</mark> <span className="secondary">(please check: {yearToConfirm.reason})</span>
      </span>
    );
  }
  return <span>{value}</span>;
}
