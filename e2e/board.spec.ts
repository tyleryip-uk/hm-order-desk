/** The order board: starting order, Sophie's approvals moving her to "Ready to quote", and Reset demo. */

import { expect, test } from "@playwright/test";
import { boardGroups, fieldRow, NAME_LABEL, openBoard, openOrder, STARTING_BOARD } from "./helpers";

test.beforeEach(({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
});

test("the board starts with orders needing a staff check first, newest customer message first", async ({ page }) => {
  await openBoard(page);
  expect(await boardGroups(page)).toEqual(STARTING_BOARD);
  await expect(page.getByRole("link", { name: "Sophie Turner" }).locator("xpath=ancestor::li")).toContainText(
    "Needs staff check: width, stone top",
  );
});

test("approving Sophie's 1300 mm width and Arabescato Marble top makes her ready to quote", async ({ page }) => {
  await openOrder(page, "sophie-turner");
  await page.getByLabel(NAME_LABEL).fill("Priya");

  await page.getByRole("button", { name: "Approve 1300 mm" }).click();
  await expect(fieldRow(page, "Width (mm)")).toContainText("Approved by Priya");
  await expect(page.locator(".order-summary")).toContainText("Needs staff check: stone top");

  await page.getByRole("button", { name: "Approve Arabescato Marble" }).click();
  await expect(fieldRow(page, "Stone top")).toContainText("Confirmed");
  await expect(page.locator(".order-summary")).toHaveText("Ready to quote Ready to quote");
  await expect(page.locator(".history-list > li")).toHaveCount(2);

  await page.getByRole("link", { name: "All orders" }).click();
  await expect(page.getByRole("heading", { name: "Ready to quote (2)" })).toBeVisible();
  expect(await boardGroups(page)).toEqual([
    { heading: "Needs staff check (2)", customers: ["Daniel Okafor", "Raj Patel"] },
    { heading: "Ready to quote (2)", customers: ["Emma Clarke", "Sophie Turner"] },
  ]);
});

test("Reset demo returns the board to its starting state", async ({ page }) => {
  await openOrder(page, "sophie-turner");
  await page.getByLabel(NAME_LABEL).fill("Priya");
  await page.getByRole("button", { name: "Approve 1300 mm" }).click();
  await page.getByRole("button", { name: "Approve Arabescato Marble" }).click();
  await expect(page.locator(".order-summary")).toHaveText("Ready to quote Ready to quote");

  await openBoard(page);
  await expect(page.getByRole("heading", { name: "Ready to quote (2)" })).toBeVisible();

  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByText("Demo reset: no approvals are saved now.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ready to quote (1)" })).toBeVisible();
  expect(await boardGroups(page)).toEqual(STARTING_BOARD);

  // Still the starting state after a reload: nothing was left in storage.
  await openBoard(page);
  expect(await boardGroups(page)).toEqual(STARTING_BOARD);
});
