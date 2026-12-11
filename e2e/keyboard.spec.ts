/** Approving with the keyboard only: Tab to move, Space or Enter to press, arrows for options. No mouse. */

import { expect, test } from "@playwright/test";
import { fieldRow, NAME_LABEL, openOrder, tabTo } from "./helpers";

test("Sophie's changes can be approved with Tab, Space and Enter", async ({ page }) => {
  await openOrder(page, "sophie-turner");

  await tabTo(page, page.getByLabel(NAME_LABEL));
  await page.keyboard.type("Priya");

  await tabTo(page, page.getByRole("button", { name: "Approve 1300 mm" }));
  await page.keyboard.press("Space");
  await expect(fieldRow(page, "Width (mm)")).toContainText("Approved by Priya");

  await tabTo(page, page.getByRole("button", { name: "Approve Arabescato Marble" }));
  await page.keyboard.press("Enter");
  await expect(fieldRow(page, "Stone top")).toContainText("Approved by Priya");
  await expect(page.locator(".order-summary")).toHaveText("Ready to quote Ready to quote");
});

test("Raj's paint colour can be chosen with the arrow keys and approved with Enter", async ({ page }) => {
  await openOrder(page, "raj-patel");
  await tabTo(page, page.getByLabel(NAME_LABEL));
  await page.keyboard.type("Priya");

  const choice = page.getByRole("group", { name: "Choose the paint colour the customer meant" });
  // Tab lands on the first option of a radio group; the arrow key moves to and selects the next.
  await tabTo(page, choice.getByRole("radio", { name: "Lichen Green" }));
  await page.keyboard.press("ArrowDown");
  await expect(choice.getByRole("radio", { name: "Forest Green" })).toBeChecked();

  await tabTo(page, choice.getByRole("button", { name: "Approve choice" }));
  await page.keyboard.press("Enter");
  await expect(fieldRow(page, "Paint colour")).toContainText("Forest Green");
  await expect(fieldRow(page, "Paint colour")).toContainText("Approved by Priya");
});
