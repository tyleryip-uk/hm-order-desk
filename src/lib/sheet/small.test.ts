/** Tests for the sheet's smaller pieces: columns, CSV, settings, Order IDs, errors, the browser record. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { columnLetter, SHEET_COLUMNS, toSheetValues } from "./columns";
import { SETTINGS_PROBLEMS, sheetSettings } from "./config";
import { csvCell, csvFileName, sheetRowCsv } from "./csv";
import { describeSheetError, SHEET_ERRORS, SheetKeyError } from "./errors";
import { nextOrderId, ukYear } from "./order-id";
import { parseSheetWrites, saveSheetWrite, SHEET_WRITES_KEY } from "./written";

describe("SHEET_COLUMNS", () => {
  it("matches data/google-sheet-columns.md, in order", () => {
    const md = readFileSync(join(process.cwd(), "data", "google-sheet-columns.md"), "utf8");
    const fromDoc = md
      .split("\n")
      .filter((l) => l.startsWith("| ") && !l.startsWith("| Column"))
      .map((l) => l.split("|")[1].trim());
    expect(fromDoc).toEqual([...SHEET_COLUMNS]);
  });

  it("column letters", () => {
    expect(columnLetter(0)).toBe("A");
    expect(columnLetter(SHEET_COLUMNS.length - 1)).toBe("T");
  });

  it("sends the size columns as numbers and everything else as text", () => {
    const cells = SHEET_COLUMNS.map(() => "12");
    const values = toSheetValues(cells);
    expect(values.filter((v) => typeof v === "number")).toHaveLength(3);
    expect(values[5]).toBe(12);
    expect(values[0]).toBe("12");
  });
});

describe("CSV", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("Wall-mounted Mixer, Chrome")).toBe('"Wall-mounted Mixer, Chrome"');
    expect(csvCell('the "dark" one')).toBe('"the ""dark"" one"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell("Heron Grey")).toBe("Heron Grey");
  });

  it("stops a spreadsheet running a cell as a formula", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+44 7700")).toBe("'+44 7700");
    expect(csvCell("-5")).toBe("'-5");
    expect(csvCell("@me")).toBe("'@me");
  });

  it("is the header row then the order's row", () => {
    const cells = SHEET_COLUMNS.map((_, i) => (i === 1 ? "Emma Clarke" : ""));
    const lines = sheetRowCsv(cells).split("\r\n");
    expect(lines[0]).toBe(SHEET_COLUMNS.join(","));
    expect(lines[1]).toBe(`,Emma Clarke${",".repeat(SHEET_COLUMNS.length - 2)}`);
    expect(lines[2]).toBe("");
  });

  it("file name", () => {
    expect(csvFileName("emma-clarke")).toBe("emma-clarke-sheet-row.csv");
  });
});

describe("sheetSettings", () => {
  const exists = () => true;
  const project = "/home/hm/order-desk";
  const full = { SHEET_WRITE_ENABLED: "true", GOOGLE_SHEET_ID: "abc", GOOGLE_APPLICATION_CREDENTIALS: "/home/hm/keys/sheet.json" };

  it("is set up with an id and a key file outside the project; tab defaults to Orders", () => {
    expect(sheetSettings(full, exists, project)).toEqual({
      configured: true,
      sheetId: "abc",
      tab: "Orders",
      credentialsPath: "/home/hm/keys/sheet.json",
    });
    expect(sheetSettings({ ...full, GOOGLE_SHEET_TAB: " 2027 orders " }, exists, project)).toMatchObject({ tab: "2027 orders" });
  });

  it("is off unless SHEET_WRITE_ENABLED is exactly true", () => {
    for (const value of [undefined, "", "false", "1", "yes", "TRUE"]) {
      expect(sheetSettings({ ...full, SHEET_WRITE_ENABLED: value }, exists, project), String(value)).toEqual({
        configured: false,
        problem: SETTINGS_PROBLEMS.writeOff,
      });
    }
    expect(sheetSettings({ ...full, SHEET_WRITE_ENABLED: " true " }, exists, project).configured).toBe(true);
  });

  it("says which setting is missing (blank counts as missing)", () => {
    expect(sheetSettings({ SHEET_WRITE_ENABLED: "true" }, exists, project)).toEqual({ configured: false, problem: SETTINGS_PROBLEMS.noSheetId });
    expect(sheetSettings({ ...full, GOOGLE_SHEET_ID: "  " }, exists, project)).toEqual({ configured: false, problem: SETTINGS_PROBLEMS.noSheetId });
    expect(sheetSettings({ SHEET_WRITE_ENABLED: "true", GOOGLE_SHEET_ID: "abc" }, exists, project)).toEqual({
      configured: false,
      problem: SETTINGS_PROBLEMS.noCredentials,
    });
  });

  it("checks the key file exists, without opening it", () => {
    const checked: string[] = [];
    const result = sheetSettings(full, (p) => (checked.push(p), false), project);
    expect(result).toEqual({ configured: false, problem: SETTINGS_PROBLEMS.noKeyFile });
    expect(checked).toEqual(["/home/hm/keys/sheet.json"]);
  });

  it("refuses a key file inside the project folder", () => {
    for (const path of ["/home/hm/order-desk/key.json", "secrets/key.json", "./key.json"]) {
      expect(sheetSettings({ ...full, GOOGLE_APPLICATION_CREDENTIALS: path }, exists, project)).toEqual({
        configured: false,
        problem: SETTINGS_PROBLEMS.keyInProject,
      });
    }
    // A sibling folder whose name starts the same isn't inside.
    expect(sheetSettings({ ...full, GOOGLE_APPLICATION_CREDENTIALS: "/home/hm/order-desk-keys/k.json" }, exists, project).configured).toBe(true);
  });

  it("never puts a setting's value in a message", () => {
    const secretish = { SHEET_WRITE_ENABLED: "true", GOOGLE_SHEET_ID: "SHEET-123", GOOGLE_APPLICATION_CREDENTIALS: "/secret/path.json" };
    const result = sheetSettings(secretish, () => false, project);
    expect(JSON.stringify(result)).not.toMatch(/SHEET-123|secret/);
  });
});

describe("nextOrderId", () => {
  it("is the next number for this year", () => {
    expect(nextOrderId(["HM-2026-0141", "HM-2026-0142", "HM-2025-0900", "", "note"], 2026)).toBe("HM-2026-0143");
  });
  it("starts at 0001 in a new year or an empty sheet", () => {
    expect(nextOrderId(["HM-2026-0142"], 2027)).toBe("HM-2027-0001");
    expect(nextOrderId([], 2026)).toBe("HM-2026-0001");
  });
  it("UK year at New Year", () => {
    expect(ukYear(new Date("2026-12-31T23:30:00Z"))).toBe(2026);
    expect(ukYear(new Date("2027-01-01T00:30:00Z"))).toBe(2027);
  });
});

describe("describeSheetError", () => {
  it.each([
    [400, SHEET_ERRORS.badRequest],
    [401, SHEET_ERRORS.badKey],
    [403, SHEET_ERRORS.notShared],
    [404, SHEET_ERRORS.notFound],
    [429, SHEET_ERRORS.rateLimited],
    [503, SHEET_ERRORS.googleDown],
  ])("status %i", (status, text) => {
    expect(describeSheetError({ response: { status } }, false)).toBe(`${text} ${SHEET_ERRORS.nothingWritten}`);
  });

  it("a key that can't be used", () => {
    expect(describeSheetError(new SheetKeyError(), true)).toBe(`${SHEET_ERRORS.badKey} ${SHEET_ERRORS.nothingWritten}`);
  });

  it("while adding, a lost connection or Google error means the row may have gone in", () => {
    expect(describeSheetError(new Error("socket hang up"), true)).toBe(`${SHEET_ERRORS.unreachable} ${SHEET_ERRORS.maybeWritten}`);
    expect(describeSheetError({ status: 500 }, true)).toBe(`${SHEET_ERRORS.googleDown} ${SHEET_ERRORS.maybeWritten}`);
    expect(describeSheetError({ status: 403 }, true)).toBe(`${SHEET_ERRORS.notShared} ${SHEET_ERRORS.nothingWritten}`);
  });

  it("never repeats the error's own text", () => {
    expect(describeSheetError(new Error("private_key=XYZ"), false)).not.toContain("XYZ");
  });
});

describe("browser record of rows added", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
  };
  const record = { sheetOrderId: "HM-2026-0001", writtenBy: "Priya", writtenAt: "2026-12-13T10:05:00.000Z" };

  it("saves and reads back, keeping other orders", () => {
    const storage = memory();
    expect(saveSheetWrite(storage, "emma-clarke", record)).toBe(true);
    expect(saveSheetWrite(storage, "sophie-turner", { ...record, sheetOrderId: "HM-2026-0002" })).toBe(true);
    expect(parseSheetWrites(storage.getItem(SHEET_WRITES_KEY))).toEqual({
      "emma-clarke": record,
      "sophie-turner": { ...record, sheetOrderId: "HM-2026-0002" },
    });
  });

  it("leaves out anything it can't read", () => {
    expect(parseSheetWrites("not json")).toEqual({});
    expect(parseSheetWrites(JSON.stringify({ a: record, b: { sheetOrderId: "" } }))).toEqual({ a: record });
  });

  it("says so when the browser won't save", () => {
    expect(saveSheetWrite(null, "emma-clarke", record)).toBe(false);
  });
});
