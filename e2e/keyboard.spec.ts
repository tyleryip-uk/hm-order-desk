/**
 * Approving with the keyboard only: Tab to move, Space or Enter to press, arrows for options.
 * No mouse. After each approval or withdrawal, focus stays in the row being worked on, and the
 * change is announced in the status line.
 */

import { expect, test, type Page } from "@playwright/test";
import { fieldRow, NAME_LABEL, openOrder, tabTo } from "./helpers";

/**
 * The page's status line, read out by screen readers when it changes (not the chase
 * draft's own "copied" line).
 */
const status = (page: Page) => page.getByRole("status").and(page.locator(".action-message:not(.chase-copy)"));

test("Sophie: approve with Space and Enter, withdraw and approve again, focus staying in the row", async ({ page }) => {
  await openOrder(page, "sophie-turner");
  await tabTo(page, page.getByLabel(NAME_LABEL));
  await page.keyboard.type("Priya");

  // Approve the width with Space: focus moves to the width row's Withdraw button.
  const width = fieldRow(page, "Width (mm)");
  await tabTo(page, width.getByRole("button", { name: "Approve 1300 mm" }));
  await page.keyboard.press("Space");
  const withdrawWidth = width.getByRole("button", { name: "Withdraw approval of Width (mm)" });
  await expect(withdrawWidth).toBeFocused();
  await expect(withdrawWidth).toHaveAccessibleDescription(/^Approved by Priya, /);
  await expect(status(page)).toHaveText("Approved: Width (mm) 1300 mm.");

  // The stone top is a few rows further on: reached in a handful of Tabs, not from the top.
  const stone = fieldRow(page, "Stone top");
  await tabTo(page, stone.getByRole("button", { name: "Approve Arabescato Marble" }), 6);
  await page.keyboard.press("Enter");
  const withdrawStone = stone.getByRole("button", { name: "Withdraw approval of Stone top" });
  await expect(withdrawStone).toBeFocused();
  await expect(status(page)).toHaveText("Approved: Stone top Arabescato Marble.");
  await expect(page.locator(".order-summary")).toHaveText("Ready to quote Ready to quote");

  // Withdraw with Enter: focus goes back to the same row's Approve button.
  await page.keyboard.press("Enter");
  const approveStone = stone.getByRole("button", { name: "Approve Arabescato Marble" });
  await expect(approveStone).toBeFocused();
  await expect(status(page)).toHaveText("Withdrawn: Stone top Arabescato Marble.");
  await expect(page.locator(".order-summary")).toContainText("Needs staff check: stone top");

  // And approve again straight away, without moving.
  await page.keyboard.press("Space");
  await expect(withdrawStone).toBeFocused();
  await expect(page.locator(".order-summary")).toHaveText("Ready to quote Ready to quote");
});

test("Raj: choose with the arrow keys, approve and withdraw, focus staying in the row", async ({ page }) => {
  await openOrder(page, "raj-patel");
  await tabTo(page, page.getByLabel(NAME_LABEL));
  await page.keyboard.type("Priya");

  const paint = fieldRow(page, "Paint colour");
  const choice = paint.getByRole("group", { name: "Choose the paint colour the customer meant" });
  // Tab lands on the first option of a radio group; the arrow key moves to and selects the next.
  await tabTo(page, choice.getByRole("radio", { name: "Lichen Green" }));
  await page.keyboard.press("ArrowDown");
  await expect(choice.getByRole("radio", { name: "Forest Green" })).toBeChecked();

  // One Tab from the options to "Approve choice".
  await tabTo(page, choice.getByRole("button", { name: "Approve choice" }), 2);
  await page.keyboard.press("Enter");
  const withdraw = paint.getByRole("button", { name: "Withdraw approval of Paint colour" });
  await expect(withdraw).toBeFocused();
  await expect(status(page)).toHaveText("Approved: Paint colour Forest Green.");
  await expect(paint).toContainText("Confirmed");

  // Withdraw with Space: back to "Approve choice", with nothing picked.
  await page.keyboard.press("Space");
  await expect(choice.getByRole("button", { name: "Approve choice" })).toBeFocused();
  await expect(status(page)).toHaveText("Withdrawn: Paint colour Forest Green.");
  await expect(choice.getByRole("radio", { checked: true })).toHaveCount(0);
});
