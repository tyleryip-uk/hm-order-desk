import { describe, expect, it } from "vitest";
import { sampleConversation } from "@/test/samples";
import { checkNote, checkNotes, noteGoesToSheet } from "./notes";
import type { Approval } from "./types";

const sophie = sampleConversation("sophie").messages;
const approve = (value: string, approvedAt = "2026-12-11T10:00:00Z"): Approval => ({
  field: "note",
  value,
  approvedBy: "Priya",
  approvedAt,
});

describe("checkNote: same evidence check as every other field", () => {
  it("Sophie's 'Wall measures 1320mm per builder' passes with her quote", () => {
    const note = checkNote(
      { text: "Wall measures 1320mm per builder", evidence: [{ quote: "Our builder says the wall is actually 1320mm", messageId: "m3" }] },
      sophie,
    );
    expect(note).toMatchObject({ status: "confirmed", problems: [], approval: null });
    expect(note.evidence[0]).toMatchObject({ verified: true, sender: "customer", messageId: "m3" });
    expect(noteGoesToSheet(note)).toBe(true);
  });

  it("an invented note fails: its quote isn't in the conversation", () => {
    const note = checkNote({ text: "Customer wants soft-close drawers", evidence: [{ quote: "soft-close drawers please", messageId: "m3" }] }, sophie);
    expect(note.status).toBe("unverified");
    expect(note.problems).toEqual(['"soft-close drawers please" doesn\'t appear word for word in the conversation.']);
    expect(noteGoesToSheet(note)).toBe(false);
  });

  it("a note with no quote fails", () => {
    const note = checkNote({ text: "Family bathroom", evidence: [] }, sophie);
    expect(note.status).toBe("unverified");
    expect(note.problems).toEqual(["There's no quote from the conversation to back this up."]);
  });

  it("a note backed only by a staff message fails (the customer's words are required)", () => {
    const note = checkNote({ text: "Double basins need 1200mm", evidence: [{ quote: "the Double Undermount Basins need a minimum", messageId: "m2" }] }, sophie);
    expect(note.status).toBe("unverified");
    expect(noteGoesToSheet(note)).toBe(false);
  });

  it("a quote pinned on the wrong message fails", () => {
    const note = checkNote({ text: "Wall measures 1320mm per builder", evidence: [{ quote: "Our builder says the wall is actually 1320mm", messageId: "m1" }] }, sophie);
    expect(note.status).toBe("unverified");
  });
});

describe("approving an unverified note", () => {
  const invented = { text: "Customer wants soft-close drawers", evidence: [{ quote: "soft-close drawers please", messageId: "m3" }] };

  it("lets it reach the sheet, but it's still shown as unverified, never confirmed", () => {
    const note = checkNote(invented, sophie, [approve("Customer wants soft-close drawers")]);
    expect(note).toMatchObject({ status: "unverified", approval: { approvedBy: "Priya" } });
    expect(noteGoesToSheet(note)).toBe(true);
  });

  it("only counts for the exact text approved", () => {
    const note = checkNote(invented, sophie, [approve("Customer wants soft-close hinges")]);
    expect(note.approval).toBeNull();
    expect(noteGoesToSheet(note)).toBe(false);
  });

  it("an approval of some other field doesn't count", () => {
    const other: Approval = { ...approve("Customer wants soft-close drawers"), field: "taps" };
    expect(checkNote(invented, sophie, [other]).approval).toBeNull();
  });
});

describe("checkNotes", () => {
  it("drops notes with no text and tidies spacing", () => {
    const notes = checkNotes(
      [
        { text: "  ", evidence: [] },
        { text: " Family bathroom ", evidence: [{ quote: "We're redoing our family bathroom", messageId: "m1" }] },
      ],
      sophie,
    );
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ text: "Family bathroom", status: "confirmed" });
  });
});
