import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDay, validISODate } from "./format.ts";

describe("formatDay", () => {
  it("formats a calendar date the same way as before", () => {
    const day = formatDay("2026-11-21");
    assert.equal(day.day, "21");
    assert.equal(day.long, formatDay("2026-11-21T12:00:00.000Z").long);
    assert.match(day.long, /21/);
    assert.equal(validISODate("2026-11-21"), true);
  });

  it("returns blanks instead of throwing when the date is empty or invalid", () => {
    assert.deepEqual(formatDay(""), { day: "", month: "", weekday: "", long: "" });
    assert.deepEqual(formatDay("ikke-en-dato"), { day: "", month: "", weekday: "", long: "" });
    assert.equal(validISODate(""), false);
    assert.equal(validISODate("2026-02-31"), false);
  });
});
