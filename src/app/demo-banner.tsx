"use client";

/** The prototype notice at the top of every page, with "Reset demo". */

import { useState } from "react";
import { resetSavedApprovals } from "./saved-approvals";

export const PROTOTYPE_NOTICE =
  "Prototype: approvals are saved only in this browser. A real version would store them on the server, with staff signing in, so the whole team sees the same approvals.";

export function DemoBanner() {
  const [message, setMessage] = useState<string | null>(null);

  const reset = () => {
    if (!window.confirm("Reset the demo? This removes every approval and withdrawal saved in this browser, and its note of orders added to the Google Sheet (rows already in the sheet stay there).")) return;
    setMessage(resetSavedApprovals() ?? "Demo reset: no approvals are saved now.");
  };

  return (
    <div className="sample-banner" role="note">
      <p>
        <strong>Sample data: fictional customers.</strong> {PROTOTYPE_NOTICE}
      </p>
      <button type="button" className="small-button" onClick={reset}>
        Reset demo
      </button>
      <p className="banner-message" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
