/**
 * Guard: the four sample orders keep the statuses the demo and the docs rely on.
 * If a rule change moves one of them, this fails: stop and look at why before changing it.
 */

import { describe, expect, it } from "vitest";
import { sampleOrder } from "@/test/orders";
import { boardCard } from "./board";

const at = "2026-12-11T14:05:00Z";

describe("sample order statuses", () => {
  it.each([
    ["emma", "Ready to quote", "Ready to quote"],
    ["raj", "Needs staff check", "Waiting on customer: taps, waste · Needs staff check: paint colour"],
    ["sophie", "Needs staff check", "Needs staff check: width, stone top"],
    ["daniel", "Needs staff check", "Waiting on customer: waste · Needs staff check: taps"],
  ] as const)("%s: %s", (name, group, summary) => {
    const card = boardCard(sampleOrder(name));
    expect(card.groupLabel).toBe(group);
    expect(card.summary).toBe(summary);
  });

  it("Sophie is Ready to quote after her two approvals", () => {
    const card = boardCard(
      sampleOrder("sophie", [
        { field: "widthMm", value: 1300, approvedBy: "Priya", approvedAt: at },
        { field: "stoneTop", value: "Arabescato Marble", approvedBy: "Priya", approvedAt: at },
      ]),
    );
    expect(card.groupLabel).toBe("Ready to quote");
    expect(card.summary).toBe("Ready to quote");
  });
});
