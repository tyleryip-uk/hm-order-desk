import { describe, expect, it } from "vitest";
import { boardCard } from "@/lib/orders/board";
import { buildOrderSpec, type OrderProposal } from "@/lib/spec/build";
import { sheetNotes } from "@/lib/sheet/notes";
import { CANT_APPROVE } from "@/lib/spec/status";
import type { OrderSpec } from "@/lib/spec/types";
import { sampleOrder } from "@/test/orders";
import { danielProposal, emmaProposal, rajProposal, sophieProposal } from "@/test/proposals";
import { sampleConversation } from "@/test/samples";
import {
  activeApprovals,
  approveField,
  approveNote,
  LOG_PROBLEMS,
  withdrawApproval,
  type ApprovalEntry,
  type LogEntry,
  type LogResult,
  type Stamp,
} from "./log";

let n = 0;
const stamp = (by = "Priya"): Stamp => ({ by, at: `2026-12-11T10:${String(n).padStart(2, "0")}:00.000Z`, id: `e${++n}` });

const specOf = (name: "emma" | "raj" | "sophie" | "daniel", proposal: OrderProposal, log: LogEntry[] = []): OrderSpec =>
  buildOrderSpec(proposal, sampleConversation(name), activeApprovals(log));

/** Unwraps a result the test expects to succeed. */
function ok(result: LogResult): LogEntry[] {
  if (!result.ok) throw new Error(`expected ok, got: ${result.problem}`);
  return result.log;
}

describe("approveField: Sophie's changed width and stone top", () => {
  const spec = specOf("sophie", sophieProposal);

  it("approving both changes makes the order ready to quote", () => {
    let log = ok(approveField([], spec, "widthMm", 1300, stamp()));
    log = ok(approveField(log, specOf("sophie", sophieProposal, log), "stoneTop", "Arabescato Marble", stamp()));
    const after = specOf("sophie", sophieProposal, log);
    expect(after.product.widthMm).toMatchObject({ status: "confirmed", value: 1300, action: { kind: "none" } });
    expect(after.product.stoneTop).toMatchObject({ status: "confirmed", value: "Arabescato Marble" });
    expect(boardCard(sampleOrder("sophie", activeApprovals(log)))).toMatchObject({ group: "ready-to-quote", summary: "Ready to quote" });
  });

  it("records who, when, what and the problems they saw", () => {
    const result = approveField([], spec, "widthMm", 1300, { by: "  Priya ", at: "2026-12-11T14:05:00.000Z", id: "a1" });
    expect(result.ok && result.entry).toEqual({
      type: "approval",
      id: "a1",
      field: "widthMm",
      value: 1300,
      reviewed: ['Changed: was 1100 mm (11 Nov 14:22, "Width 1100mm please"). Please approve the new value.'],
      approvedBy: "Priya",
      approvedAt: "2026-12-11T14:05:00.000Z",
    });
  });

  it("only the value shown can be approved, not the earlier one", () => {
    expect(approveField([], spec, "widthMm", 1100, stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.wrongValue });
  });

  it("needs a name", () => {
    expect(approveField([], spec, "widthMm", 1300, stamp("  "))).toEqual({ ok: false, problem: LOG_PROBLEMS.noName });
  });

  it("refuses an unknown field", () => {
    expect(approveField([], spec, "price", 1300, stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.notAllowed });
  });
});

describe("approveField: Raj's paint colour must be chosen", () => {
  const spec = specOf("raj", rajProposal);

  it("offers the candidates, not a plain OK", () => {
    expect(spec.product.paintColour.action).toEqual({ kind: "choose", options: ["Lichen Green", "Forest Green"] });
    expect(approveField([], spec, "paintColour", null, stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.mustChoose });
  });

  it("refuses an option that isn't a candidate", () => {
    expect(approveField([], spec, "paintColour", "Heron Grey", stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.mustChoose });
  });

  it("choosing one confirms it, stores the catalogue name and what it was chosen from", () => {
    const result = approveField([], spec, "paintColour", "forest  green", stamp());
    if (!result.ok) throw new Error(result.problem);
    expect(result.entry).toMatchObject({ value: "Forest Green", choseFrom: ["Lichen Green", "Forest Green"] });
    expect(specOf("raj", rajProposal, result.log).product.paintColour).toMatchObject({ status: "confirmed", value: "Forest Green" });
  });

  it("a field the customer hasn't decided can't be approved", () => {
    expect(spec.product.taps).toMatchObject({ status: "missing", action: { kind: "none", reason: null } });
    expect(approveField([], spec, "taps", "Deck Mixer, Chrome", stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.notAllowed });
  });

  it("an already confirmed field has nothing to approve", () => {
    expect(approveField([], spec, "widthMm", 700, stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.notAllowed });
  });
});

describe("approval never clears unverified, catalogue or rule problems", () => {
  it("unverified: a quote not in the conversation", () => {
    const invented: OrderProposal = {
      ...sophieProposal,
      product: { ...sophieProposal.product, widthMm: { ...sophieProposal.product.widthMm, evidence: [{ quote: "Width 1300mm exactly", messageId: "m3" }] } },
    };
    const spec = specOf("sophie", invented);
    expect(spec.product.widthMm).toMatchObject({ status: "unverified", action: { kind: "none", reason: CANT_APPROVE.unverified } });
    expect(approveField([], spec, "widthMm", 1300, stamp())).toEqual({ ok: false, problem: CANT_APPROVE.unverified });
  });

  it("catalogue: a size we don't make", () => {
    const tooWide: OrderProposal = {
      ...emmaProposal,
      product: { ...emmaProposal.product, widthMm: { value: 5000, evidence: [{ quote: "The space is 1000mm wide.", messageId: "m1" }] } },
    };
    const spec = specOf("emma", tooWide);
    expect(spec.product.widthMm).toMatchObject({ status: "conflict", action: { kind: "none", reason: CANT_APPROVE.blocking } });
    expect(approveField([], spec, "widthMm", 5000, stamp())).toEqual({ ok: false, problem: CANT_APPROVE.blocking });
  });

  it("rule: a double basin on a unit that's too narrow", () => {
    const narrow: OrderProposal = {
      ...sophieProposal,
      product: { ...sophieProposal.product, widthMm: { value: 1100, evidence: [{ quote: "Width 1100mm please", messageId: "m1" }] } },
    };
    const spec = specOf("sophie", narrow);
    expect(spec.product.basin).toMatchObject({ status: "conflict", action: { kind: "none", reason: CANT_APPROVE.blocking } });
    expect(approveField([], spec, "basin", "Double Undermount Basins", stamp())).toEqual({ ok: false, problem: CANT_APPROVE.blocking });
  });
});

describe("approveField: taps keep their quantity", () => {
  it("records the quantity approved with the taps", () => {
    const result = approveField([], specOf("daniel", danielProposal), "taps", "Wall-mounted Mixer, Brushed Brass", stamp());
    expect(result.ok && result.entry).toMatchObject({ field: "taps", quantity: 1 });
  });

  it("an approval for 1 tap doesn't cover 2", () => {
    const log = ok(approveField([], specOf("daniel", danielProposal), "taps", "Wall-mounted Mixer, Brushed Brass", stamp()));
    const two: OrderProposal = { ...danielProposal, product: { ...danielProposal.product, taps: { ...danielProposal.product.taps, quantity: 2 } } };
    expect(specOf("daniel", two, log).product.taps.status).toBe("conflict");
  });
});

describe("approveNote: only the exact text", () => {
  const invented = { text: "Customer wants soft-close drawers", evidence: [{ quote: "soft-close drawers please", messageId: "m3" }] };
  const withNote: OrderProposal = { ...sophieProposal, notes: [invented] };
  const spec = specOf("sophie", withNote);

  it("approving the exact text puts it in the sheet's Notes column, still unverified", () => {
    const log = ok(approveNote([], spec, "Customer wants soft-close drawers", stamp()));
    const after = specOf("sophie", withNote, log);
    expect(after.details.notes[0]).toMatchObject({ status: "unverified", approval: { approvedBy: "Priya" } });
    expect(sheetNotes(after)).toBe("Taps x2; Customer wants soft-close drawers");
  });

  it("any other text is refused, even a small change", () => {
    for (const text of ["customer wants soft-close drawers", "Customer wants soft close drawers", "Customer wants soft-close drawers."]) {
      expect(approveNote([], spec, text, stamp()), text).toEqual({ ok: false, problem: LOG_PROBLEMS.noNote });
    }
  });

  it("a verified note doesn't need approval, and an approved one can't be approved twice", () => {
    expect(approveNote([], specOf("sophie", sophieProposal), "Wall measures 1320mm", stamp()).ok).toBe(false);
    const log = ok(approveNote([], spec, invented.text, stamp()));
    expect(approveNote(log, specOf("sophie", withNote, log), invented.text, stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.noNote });
  });
});

describe("withdrawApproval", () => {
  const approveWidth = (log: LogEntry[] = []) => ok(approveField(log, specOf("sophie", sophieProposal, log), "widthMm", 1300, stamp()));

  it("returns the field to its previous status and keeps the approval in the log", () => {
    const approved = approveWidth();
    const approvalId = approved[0].id;
    const log = ok(withdrawApproval(approved, approvalId, stamp("Sam")));

    expect(log).toHaveLength(2);
    expect(log[0]).toEqual(approved[0]);
    expect(log[1]).toMatchObject({ type: "withdrawal", approvalId, withdrawnBy: "Sam" });
    const before = specOf("sophie", sophieProposal);
    const after = specOf("sophie", sophieProposal, log);
    expect(after.product.widthMm).toEqual(before.product.widthMm);
    expect(after.product.widthMm).toMatchObject({ status: "conflict", action: { kind: "approve", value: 1300 } });
  });

  it("Sophie goes back from ready to quote to needing a staff check", () => {
    let log = approveWidth();
    log = ok(approveField(log, specOf("sophie", sophieProposal, log), "stoneTop", "Arabescato Marble", stamp()));
    expect(boardCard(sampleOrder("sophie", activeApprovals(log))).group).toBe("ready-to-quote");
    log = ok(withdrawApproval(log, log[1].id, stamp()));
    expect(boardCard(sampleOrder("sophie", activeApprovals(log)))).toMatchObject({ group: "needs-staff-check", summary: "Needs staff check: stone top" });
  });

  it("a withdrawn choice can be chosen again, differently", () => {
    const spec = specOf("raj", rajProposal);
    let log = ok(approveField([], spec, "paintColour", "Forest Green", stamp()));
    log = ok(withdrawApproval(log, log[0].id, stamp()));
    const back = specOf("raj", rajProposal, log);
    expect(back.product.paintColour).toMatchObject({ status: "conflict", value: null, action: { kind: "choose" } });
    log = ok(approveField(log, back, "paintColour", "Lichen Green", stamp()));
    expect(specOf("raj", rajProposal, log).product.paintColour).toMatchObject({ status: "confirmed", value: "Lichen Green" });
    expect(log.map((e) => e.type)).toEqual(["approval", "withdrawal", "approval"]);
  });

  it("if an earlier approval of the same field is still in use, the field goes back to that one", () => {
    const first: ApprovalEntry = { type: "approval", id: "a", field: "widthMm", value: 1300, reviewed: [], approvedBy: "Priya", approvedAt: "2026-12-11T09:00:00.000Z" };
    const second: ApprovalEntry = { ...first, id: "b", approvedBy: "Sam", approvedAt: "2026-12-11T10:00:00.000Z" };
    const log = ok(withdrawApproval([first, second], "b", stamp()));
    expect(specOf("sophie", sophieProposal, log).product.widthMm).toMatchObject({ status: "confirmed", approval: { id: "a", approvedBy: "Priya" } });
  });

  it("a withdrawn note approval takes the note out of the sheet again", () => {
    const withNote: OrderProposal = { ...sophieProposal, notes: [{ text: "Soft-close drawers", evidence: [{ quote: "soft-close please", messageId: "m3" }] }] };
    let log = ok(approveNote([], specOf("sophie", withNote), "Soft-close drawers", stamp()));
    log = ok(withdrawApproval(log, log[0].id, stamp()));
    expect(sheetNotes(specOf("sophie", withNote, log))).toBe("Taps x2");
  });

  it("refuses an unknown approval, one already withdrawn, and no name", () => {
    const log = approveWidth();
    expect(withdrawApproval(log, "nope", stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.noApproval });
    expect(withdrawApproval(log, log[0].id, stamp(""))).toEqual({ ok: false, problem: LOG_PROBLEMS.noName });
    const withdrawn = ok(withdrawApproval(log, log[0].id, stamp()));
    expect(withdrawApproval(withdrawn, log[0].id, stamp())).toEqual({ ok: false, problem: LOG_PROBLEMS.alreadyWithdrawn });
  });

  it("never changes the log it was given", () => {
    const log = approveWidth();
    const copy = structuredClone(log);
    withdrawApproval(log, log[0].id, stamp());
    approveField(log, specOf("sophie", sophieProposal, log), "stoneTop", "Arabescato Marble", stamp());
    expect(log).toEqual(copy);
  });
});

describe("activeApprovals", () => {
  it("leaves out withdrawn approvals and keeps the id", () => {
    const a: ApprovalEntry = { type: "approval", id: "a", field: "taps", value: "X", quantity: 2, reviewed: ["r"], approvedBy: "P", approvedAt: "2026-12-11T09:00:00.000Z" };
    const b: ApprovalEntry = { ...a, id: "b", field: "waste" };
    expect(activeApprovals([a, b, { type: "withdrawal", id: "w", approvalId: "a", withdrawnBy: "P", withdrawnAt: "2026-12-11T09:30:00.000Z" }])).toEqual([
      { id: "b", field: "waste", value: "X", quantity: 2, approvedBy: "P", approvedAt: "2026-12-11T09:00:00.000Z" },
    ]);
  });
});
