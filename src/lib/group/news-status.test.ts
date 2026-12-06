import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { PAST_UNPUBLISHED, isNewsExpired, normalizePostedOn, osloTodayISO, resolveNewsAudience, withOsloExpiry } from "./news-status.ts";

const TODAY = "2026-11-21";

describe("resolveNewsAudience", () => {
  it("keeps a past-dated post unpublished and returns the reason the page shows", () => {
    const result = resolveNewsAudience("2026-11-20", "alle", TODAY);
    assert.equal(result.audience, "skjult");
    assert.equal(result.published, false);
    assert.equal(result.reason, PAST_UNPUBLISHED);
    assert.match(result.reason ?? "", /upublisert/);
    assert.match(result.reason ?? "", /Endre datoen/);
  });

  it("publishes a future-dated post with the chosen audience", () => {
    const result = resolveNewsAudience("2026-12-18", "alle", TODAY);
    assert.equal(result.audience, "alle");
    assert.equal(result.published, true);
    assert.equal(result.reason, null);
  });

  it("publishes a post dated today", () => {
    const result = resolveNewsAudience("2026-11-21", "helper", TODAY);
    assert.equal(result.audience, "helper");
    assert.equal(result.published, true);
    assert.equal(result.reason, null);
  });

  it("leaves an explicit unpublished choice unpublished without a warning", () => {
    assert.deepEqual(resolveNewsAudience("2026-12-18", "skjult", TODAY), {
      audience: "skjult",
      published: false,
      reason: null,
    });
  });
});

describe("osloTodayISO", () => {
  it("rolls at midnight in winter (CET, UTC+1) while UTC is still the previous day", () => {
    const before = new Date("2026-01-15T22:59:00Z");
    const after = new Date("2026-01-15T23:30:00Z");
    assert.equal(osloTodayISO(before), "2026-01-15");
    assert.equal(osloTodayISO(after), "2026-01-16");
    assert.equal(before.toISOString().slice(0, 10), "2026-01-15");
    assert.equal(after.toISOString().slice(0, 10), "2026-01-15");
    assert.equal(resolveNewsAudience("2026-01-15", "alle", osloTodayISO(after)).published, false);
    assert.equal(resolveNewsAudience("2026-01-15", "alle", osloTodayISO(after)).reason, PAST_UNPUBLISHED);
  });

  it("rolls at midnight in summer (CEST, UTC+2) during the two-hour UTC lag", () => {
    const before = new Date("2026-07-15T21:59:00Z");
    const after = new Date("2026-07-15T23:30:00Z");
    assert.equal(osloTodayISO(before), "2026-07-15");
    assert.equal(osloTodayISO(after), "2026-07-16");
    assert.equal(after.toISOString().slice(0, 10), "2026-07-15");
    assert.equal(isNewsExpired("2026-07-15", osloTodayISO(after)), true);
    assert.equal(resolveNewsAudience("2026-07-16", "alle", osloTodayISO(after)).published, true);
  });

  it("returns the Oslo date when the process clock is in another zone", () => {
    const script = `
      import { osloTodayISO } from "./src/lib/group/news-status.ts";
      const instant = new Date("2026-01-15T22:30:00Z");
      const local = instant.getFullYear() + "-" + String(instant.getMonth() + 1).padStart(2, "0") + "-" + String(instant.getDate()).padStart(2, "0");
      console.log(osloTodayISO(instant));
      console.log(local);
    `;
    const result = spawnSync(process.execPath, ["--experimental-strip-types", "-e", script], {
      cwd: fileURLToPath(new URL("../../../", import.meta.url)),
      env: { ...process.env, TZ: "Pacific/Auckland" },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const [oslo, local] = result.stdout.trim().split("\n");
    assert.equal(oslo, "2026-01-15");
    assert.equal(local, "2026-01-16");
    assert.notEqual(oslo, local);
  });

  it("normalizes a timestamp onto the Oslo calendar date, not a UTC slice", () => {
    const instant = new Date("2026-01-15T23:30:00Z");
    assert.equal(normalizePostedOn(instant), "2026-01-16");
    assert.equal(instant.toISOString().slice(0, 10), "2026-01-15");
    assert.equal(normalizePostedOn("2026-11-20"), "2026-11-20");
    assert.equal(normalizePostedOn("2026-01-15 23:30:00+00"), "2026-01-16");
    assert.equal(normalizePostedOn("2026-02-31"), "");
    assert.equal(normalizePostedOn("2024-02-29"), "2024-02-29");
  });

  it("keeps the intended audience when a post expires at midnight", () => {
    const [item] = withOsloExpiry(
      [{ postedOn: "2026-11-20", audience: "helper" as const, published: true, expired: false }],
      "2026-11-21",
    );
    assert.equal(item.expired, true);
    assert.equal(item.published, false);
    assert.equal(item.audience, "helper");
  });
});

