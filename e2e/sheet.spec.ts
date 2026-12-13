/**
 * "Write to sheet" on the order page. The test server runs with the Google Sheet settings
 * unset (playwright.config.ts, global-setup.ts), so it offers the CSV download and nothing
 * can ever be written to a real sheet.
 */

import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { SHEET_COLUMNS } from "../src/lib/sheet/columns";
import { openOrder } from "./helpers";

const section = (page: Page) => page.getByRole("region", { name: "Write to sheet" });

test("the test server has no Google Sheet set up", async ({ request }) => {
  const res = await request.get("/api/sheet");
  expect(await res.json()).toMatchObject({ configured: false });
  const post = await request.post("/api/sheet", { data: {} });
  expect(post.status()).toBe(503);
});

test("Emma: preview the row in the sheet's column order, then download it as CSV", async ({ page }) => {
  await openOrder(page, "emma-clarke");
  await section(page).getByRole("button", { name: "Write to sheet" }).click();

  const preview = section(page).getByRole("table", { name: "Row for the sheet: check every value" });
  expect(await preview.getByRole("rowheader").allInnerTexts()).toEqual([...SHEET_COLUMNS]);
  await expect(preview.getByRole("row", { name: /^Paint colour/ })).toContainText("Heron Grey");
  await expect(preview.getByRole("row", { name: /^Notes/ })).toContainText("Tap pipework already in wall");
  await expect(preview.getByRole("row", { name: /^Notes/ })).toContainText(
    "Tap pipework already in wall: “our plumber has already put the pipes in the wall.” (Emma Clarke, Tue 17 Nov 2026, 20:05)",
  );
  await expect(preview.getByRole("row", { name: /^Last updated/ })).toContainText("17/11/2026 20:05");
  await expect(preview.getByRole("row", { name: /^Order ID/ })).toContainText("(blank: given when added to the sheet)");

  await expect(section(page)).toContainText("The Google Sheet isn't set up here");
  await expect(section(page).getByRole("button", { name: "Add this row to the sheet" })).toHaveCount(0);

  const downloading = page.waitForEvent("download");
  await section(page).getByRole("button", { name: "Download CSV" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("emma-clarke-sheet-row.csv");
  const csv = (await readFile(await download.path())).toString("utf8").replace(/^﻿/, "");
  const [header, row] = csv.split("\r\n");
  expect(header).toBe(SHEET_COLUMNS.join(","));
  expect(row).toBe(
    ',Emma Clarke,Email,,Ready to quote,1000,550,460,Heron Grey,Carrara Marble,Oval Undermount Basin,"Wall-mounted Mixer, Chrome","Click-clack Waste, Chrome",,,,,,Tap pipework already in wall,17/11/2026 20:05',
  );
});

test("Raj isn't ready to quote: no Write to sheet button", async ({ page }) => {
  await openOrder(page, "raj-patel");
  await expect(section(page)).toContainText("This order can be added to the sheet once it's Ready to quote.");
  await expect(section(page).getByRole("button")).toHaveCount(0);
});

test("an order already in the sheet says so at the top and offers no Add button", async ({ page }) => {
  // Answered in the browser: these requests never reach the test server (which has no sheet) or Google.
  let posts = 0;
  await page.route("**/api/sheet", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true, problem: null } });
    posts++;
    expect(route.request().postDataJSON()).toMatchObject({ mode: "check", orderId: "emma-clarke" });
    return route.fulfill({
      status: 409,
      json: {
        ok: false,
        problem: "This order is already in the sheet as HM-2026-0001. Nothing was added.",
        alreadyInSheet: { sheetOrderId: "HM-2026-0001" },
      },
    });
  });

  await openOrder(page, "emma-clarke");
  await section(page).getByRole("button", { name: "Write to sheet" }).click();

  const already = section(page).locator(".sheet-already");
  await expect(already).toHaveText("Already in the sheet as HM-2026-0001. Nothing more will be added for this order.");
  // It comes before the preview table.
  const box = await already.boundingBox();
  const table = await section(page).getByRole("table").boundingBox();
  expect(box!.y).toBeLessThan(table!.y);
  await expect(section(page).getByRole("button", { name: "Add this row to the sheet" })).toHaveCount(0);
  await expect(section(page)).not.toContainText("Nothing was added.");
  expect(posts).toBe(1);
});
