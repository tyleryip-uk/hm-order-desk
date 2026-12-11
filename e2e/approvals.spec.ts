/**
 * Approval controls on the order page, in a real browser.
 * Uses Raj Patel's sample order: his paint colour could be Lichen Green or Forest Green.
 */

import { expect, test, type Page } from "@playwright/test";

const NAME_LABEL = "Your name (shown on every approval)";

async function openRaj(page: Page) {
  await page.goto("/orders/raj-patel");
  await expect(page.getByText("Checking approvals saved in this browser…")).toHaveCount(0);
  await page.getByLabel(NAME_LABEL).fill("Priya");
}

const paintChoice = (page: Page) => page.getByRole("group", { name: "Choose the paint colour the customer meant" });

test("Approve choice with nothing picked says so beside the options and moves to the first one", async ({ page }) => {
  await openRaj(page);
  const choice = paintChoice(page);

  await choice.getByRole("button", { name: "Approve choice" }).click();

  // Visible beside the options, and announced to screen readers.
  const alert = choice.getByRole("alert");
  await expect(alert).toHaveText("Please choose Lichen Green or Forest Green first.");
  await expect(alert).toBeVisible();
  await expect(choice.getByRole("radio", { name: "Lichen Green" })).toBeFocused();
  await expect(choice).toHaveAccessibleDescription("Please choose Lichen Green or Forest Green first.");

  // Nothing was approved or added to the history.
  await expect(page.getByText("No approvals yet.")).toBeVisible();
  await expect(page.locator("tr", { hasText: "Paint colour" }).first()).toContainText("Needs staff check");
});

test("picking an option clears the message, and approving it confirms the paint colour", async ({ page }) => {
  await openRaj(page);
  const choice = paintChoice(page);

  await choice.getByRole("button", { name: "Approve choice" }).click();
  await choice.getByRole("radio", { name: "Forest Green" }).check();
  await expect(choice.getByRole("alert")).toBeEmpty();

  await choice.getByRole("button", { name: "Approve choice" }).click();
  const row = page.locator("tr", { hasText: "Paint colour" }).first();
  await expect(row).toContainText("Forest Green");
  await expect(row).toContainText("Confirmed");
  await expect(page.locator(".history-list > li").first()).toContainText(
    "Chose Paint colour: Forest Green (chosen from Lichen Green or Forest Green)",
  );
});
