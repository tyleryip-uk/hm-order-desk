import { describe, expect, it } from "vitest";
import { CANT_APPROVE, decideAction, decideStatus, type ActionInput, type StatusInput } from "./status";

const base: StatusInput = {
  hasValue: true,
  hasCandidates: false,
  evidenceOk: true,
  blockingProblems: [],
  reviewReasons: [],
  approved: false,
};

describe("decideStatus", () => {
  it("no value and no candidates → missing", () => {
    expect(decideStatus({ ...base, hasValue: false })).toBe("missing");
  });

  it("no value but candidates → conflict (a person must choose)", () => {
    expect(decideStatus({ ...base, hasValue: false, hasCandidates: true })).toBe("conflict");
  });

  it("evidence failure beats everything, even an approval → unverified", () => {
    expect(decideStatus({ ...base, evidenceOk: false, blockingProblems: ["x"], approved: true })).toBe("unverified");
  });

  it("a blocking problem → conflict, even if approved", () => {
    expect(decideStatus({ ...base, blockingProblems: ["Not in catalogue"], approved: true })).toBe("conflict");
  });

  it("a review reason → conflict until approved", () => {
    expect(decideStatus({ ...base, reviewReasons: ["Changed"] })).toBe("conflict");
    expect(decideStatus({ ...base, reviewReasons: ["Changed"], approved: true })).toBe("confirmed");
  });

  it("all checks pass → confirmed", () => {
    expect(decideStatus(base)).toBe("confirmed");
  });
});

describe("decideAction: approval only where it can help", () => {
  const input: ActionInput<string> = {
    value: "Arabescato Marble",
    candidates: [],
    evidenceOk: true,
    blockingProblems: [],
    reviewReasons: ["Changed: was White Quartz"],
    approved: false,
  };

  it("a value with something to check → approve that value", () => {
    expect(decideAction(input)).toEqual({ kind: "approve", value: "Arabescato Marble" });
  });

  it("candidates → choose one, never a plain OK (even with a value)", () => {
    expect(decideAction({ ...input, value: null, candidates: ["Lichen Green", "Forest Green"] })).toEqual({
      kind: "choose",
      options: ["Lichen Green", "Forest Green"],
    });
    expect(decideAction({ ...input, candidates: ["A", "B"] }).kind).toBe("choose");
  });

  it("a failed quote → nothing to approve, and says why", () => {
    expect(decideAction({ ...input, evidenceOk: false })).toEqual({ kind: "none", reason: CANT_APPROVE.unverified });
    expect(decideAction({ ...input, evidenceOk: false, candidates: ["A", "B"] })).toEqual({ kind: "none", reason: CANT_APPROVE.unverified });
  });

  it("a catalogue or rule problem → nothing to approve, and says why", () => {
    expect(decideAction({ ...input, blockingProblems: ["We don't make 5000 mm"] })).toEqual({ kind: "none", reason: CANT_APPROVE.blocking });
    expect(decideAction({ ...input, blockingProblems: ["x"], candidates: ["A", "B"] })).toEqual({ kind: "none", reason: CANT_APPROVE.blocking });
  });

  it("missing, already approved, or nothing to check → nothing to do", () => {
    expect(decideAction({ ...input, value: null })).toEqual({ kind: "none", reason: null });
    expect(decideAction({ ...input, approved: true })).toEqual({ kind: "none", reason: null });
    expect(decideAction({ ...input, reviewReasons: [] })).toEqual({ kind: "none", reason: null });
  });
});
