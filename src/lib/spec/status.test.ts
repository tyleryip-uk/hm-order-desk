import { describe, expect, it } from "vitest";
import { decideStatus, type StatusInput } from "./status";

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
