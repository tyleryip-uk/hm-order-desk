/** Shown while the browser's saved approvals are read, and if they can't be. */

/** "Checking approvals…" until storage is read, and any problem reading it. */
export function SavedApprovalsStatus({ ready, problem }: { ready: boolean; problem: string | null }) {
  return (
    <div aria-live="polite">
      {!ready && <p className="hint">Checking approvals saved in this browser…</p>}
      {problem && (
        <p className="error-box" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
