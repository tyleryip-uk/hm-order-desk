/** Shared steps for the browser checks. */

import { expect, type Locator, type Page } from "@playwright/test";

export const NAME_LABEL = "Your name (shown on every approval)";

/** The board as it starts with no approvals saved (sample orders, recorded replies). */
export const STARTING_BOARD = [
  { heading: "Needs staff check (3)", customers: ["Daniel Okafor", "Raj Patel", "Sophie Turner"] },
  { heading: "Ready to quote (1)", customers: ["Emma Clarke"] },
];

/** Waits until the page has read the approvals saved in this browser. */
export async function waitForSavedApprovals(page: Page) {
  await expect(page.getByText("Checking approvals saved in this browser…")).toHaveCount(0);
}

export async function openBoard(page: Page) {
  await page.goto("/");
  await waitForSavedApprovals(page);
}

export async function openOrder(page: Page, id: string) {
  await page.goto(`/orders/${id}`);
  await waitForSavedApprovals(page);
}

/** Each board group's heading and its customers, in the order shown. */
export async function boardGroups(page: Page) {
  const groups = page.locator("section.board-group");
  const result: { heading: string; customers: string[] }[] = [];
  for (const group of await groups.all()) {
    result.push({
      heading: await group.getByRole("heading", { level: 2 }).innerText(),
      customers: await group.getByRole("heading", { level: 3 }).allInnerTexts(),
    });
  }
  return result;
}

/** A field's row in the order spec table, found by its field name. */
export function fieldRow(page: Page, label: string): Locator {
  return page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: label, exact: true }) });
}

/**
 * Presses Tab (keyboard only, no mouse) until `target` has focus. Fails if it isn't
 * reached within `max` presses.
 */
export async function tabTo(page: Page, target: Locator, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Couldn't reach ${target} with the Tab key in ${max} presses`);
}
