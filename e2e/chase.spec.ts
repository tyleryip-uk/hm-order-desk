/**
 * "Draft a message to the customer" on the order page: the draft is editable, Copy puts the
 * edited text on the clipboard, and nothing is sent. Ready-to-quote orders need no chase.
 */

import { expect, test, type Page } from "@playwright/test";
import { NAME_LABEL, openOrder } from "./helpers";

const chase = (page: Page) => page.getByRole("region", { name: "Draft a message to the customer" });
const message = (page: Page) => chase(page).getByLabel("Message (you can edit it)");

test("Raj's draft is a WhatsApp message; staff can edit it and copy it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openOrder(page, "raj-patel");

  await expect(chase(page)).toContainText("Asks about: paint colour, taps and waste.");
  await expect(chase(page).getByRole("radio", { name: "WhatsApp" })).toBeChecked();
  await expect(message(page)).toHaveValue(/did you mean Lichen Green or Forest Green\?/);

  await message(page).fill("Hi Raj! Which taps would you like? Thanks!");
  await chase(page).getByRole("button", { name: "Copy", exact: true }).click();
  await expect(chase(page).locator(".chase-copy")).toHaveText("Message copied. Paste it into WhatsApp and send it yourself.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Hi Raj! Which taps would you like? Thanks!");
});

test("switching channel after editing asks first; Email adds a subject", async ({ page }) => {
  await openOrder(page, "raj-patel");
  await message(page).fill("my own words");

  page.once("dialog", (d) => d.dismiss());
  await chase(page).getByRole("radio", { name: "Email" }).click();
  await expect(chase(page).getByRole("radio", { name: "WhatsApp" })).toBeChecked();
  await expect(message(page)).toHaveValue("my own words");

  page.once("dialog", (d) => d.accept());
  await chase(page).getByRole("radio", { name: "Email" }).click();
  await expect(chase(page).getByLabel("Subject")).toHaveValue("A few questions about your vanity unit");
  await expect(message(page)).toHaveValue(/^Hi Raj,\n/);
  await expect(message(page)).toHaveValue(/Best wishes,\nHollins & Marsh$/);
});

test("choosing Raj's paint colour takes it out of the draft", async ({ page }) => {
  await openOrder(page, "raj-patel");
  await page.getByLabel(NAME_LABEL).fill("Priya");
  const choice = page.getByRole("group", { name: "Choose the paint colour the customer meant" });
  await choice.getByRole("radio", { name: "Lichen Green" }).check();
  await choice.getByRole("button", { name: "Approve choice" }).click();

  await expect(chase(page)).toContainText("Asks about: taps and waste.");
  await expect(message(page)).not.toHaveValue(/Lichen/);
});

test("Emma is ready to quote: nothing to ask", async ({ page }) => {
  await openOrder(page, "emma-clarke");
  await expect(chase(page)).toContainText("Nothing to ask the customer: this order is ready to quote.");
  await expect(chase(page).getByRole("textbox")).toHaveCount(0);
});
