import { describe, expect, it } from "vitest";
import { DELIVERY_WEEK_PROBLEMS, deliveryWeek, readSingleDate } from "./delivery-week";

const DANIEL_MESSAGE = "2026-11-26T19:22";

describe("deliveryWeek", () => {
  it("Daniel: 'the week of 18 January', written 26 Nov 2026 → w/c 18 Jan 2027, year assumed", () => {
    expect(deliveryWeek("ideally in the week of 18 January", DANIEL_MESSAGE)).toEqual({
      ok: true,
      text: "w/c 18 Jan 2027",
      year: 2027,
      assumedYear: true,
      warnings: [],
    });
  });

  it.each([
    ["w/c 18th Jan", "w/c 18 Jan 2027"],
    ["week commencing 18th of January", "w/c 18 Jan 2027"],
    ["January 18", "w/c 18 Jan 2027"],
    ["Jan. 18th", "w/c 18 Jan 2027"],
    ["w/c 18/1", "w/c 18 Jan 2027"],
    ["18/01", "w/c 18 Jan 2027"],
    ["SEPT 7", "w/c 7 Sep 2027"],
  ])("reads %j", (wording, text) => {
    const result = deliveryWeek(wording, DANIEL_MESSAGE);
    expect(result.ok && result.text).toBe(text);
  });

  it("uses the same year when the date is still to come that year", () => {
    const result = deliveryWeek("week of 7 December", DANIEL_MESSAGE);
    expect(result).toMatchObject({ ok: true, text: "w/c 7 Dec 2026", assumedYear: true });
  });

  it("a date on the message day itself is that year", () => {
    expect(deliveryWeek("26 November", DANIEL_MESSAGE)).toMatchObject({ ok: true, year: 2026 });
  });

  it("uses a year the customer gave, and doesn't mark it as assumed", () => {
    expect(deliveryWeek("w/c 18 January 2027", DANIEL_MESSAGE)).toMatchObject({ ok: true, text: "w/c 18 Jan 2027", assumedYear: false });
    expect(deliveryWeek("18/1/27", DANIEL_MESSAGE)).toMatchObject({ ok: true, text: "w/c 18 Jan 2027", assumedYear: false });
    expect(deliveryWeek("January 18, 2028", null)).toMatchObject({ ok: true, text: "w/c 18 Jan 2028", assumedYear: false });
  });

  it("keeps a date that isn't a Monday, with a warning", () => {
    expect(deliveryWeek("week of 21 January", DANIEL_MESSAGE)).toEqual({
      ok: true,
      text: "w/c 21 Jan 2027",
      year: 2027,
      assumedYear: true,
      warnings: ["21 Jan 2027 is a Thursday, not a Monday. Check which week the customer means."],
    });
  });

  it("leaves it blank when there's no date", () => {
    expect(deliveryWeek("mid January", DANIEL_MESSAGE)).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.noDate });
    expect(deliveryWeek("as soon as possible", DANIEL_MESSAGE)).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.noDate });
  });

  it("leaves it blank when there's more than one date", () => {
    expect(deliveryWeek("between 11 and 18 January", DANIEL_MESSAGE)).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.severalDates });
    expect(deliveryWeek("18 January or 25 January", DANIEL_MESSAGE)).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.severalDates });
  });

  it("leaves it blank for a date that doesn't exist", () => {
    expect(deliveryWeek("31 February", DANIEL_MESSAGE)).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.badDate });
    expect(deliveryWeek("29/2/2027", DANIEL_MESSAGE)).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.badDate });
  });

  it("leaves it blank when there's no year and no message date", () => {
    expect(deliveryWeek("18 January", null)).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.noYear });
  });
});

describe("readSingleDate (shared by the evidence check and the sheet)", () => {
  it.each([
    ["18th Jan", { day: 18, month: 1, year: null }],
    ["w/c 18th January", { day: 18, month: 1, year: null }],
    ["the week of 18 January", { day: 18, month: 1, year: null }],
    ["Jan 18th", { day: 18, month: 1, year: null }],
    ["18/1/27", { day: 18, month: 1, year: 2027 }],
    ["18 January 2027", { day: 18, month: 1, year: 2027 }],
  ])("%j", (wording, date) => {
    expect(readSingleDate(wording)).toEqual({ ok: true, ...date });
  });

  it("refuses no date, several dates, and impossible dates", () => {
    expect(readSingleDate("asap")).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.noDate });
    expect(readSingleDate("18 or 25 Jan")).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.severalDates });
    expect(readSingleDate("31 February")).toEqual({ ok: false, problem: DELIVERY_WEEK_PROBLEMS.badDate });
  });
});
