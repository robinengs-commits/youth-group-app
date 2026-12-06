import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seesFeed, visibleAudiences } from "./access.ts";

const ROLES = [undefined, "pending", "helper", "guide", "leader", "admin"] as const;
const AUDIENCES = ["alle", "helper", "guide", "leader", "skjult"] as const;

const EXPECTED: Record<string, string[]> = {
  none: ["alle"],
  pending: ["alle"],
  helper: ["alle", "helper"],
  guide: ["alle", "helper", "guide"],
  leader: ["alle", "helper", "guide", "leader"],
  admin: ["alle", "helper", "guide", "leader"],
};

describe("visibleAudiences", () => {
  for (const role of ROLES) {
    const key = role ?? "none";
    it(`${key} sees ${EXPECTED[key].join(", ")}`, () => {
      assert.deepEqual(visibleAudiences(role), EXPECTED[key]);
      for (const audience of AUDIENCES) {
        assert.equal(seesFeed(role, audience), EXPECTED[key].includes(audience));
      }
    });
  }

  it("treats the old ledere label as leader", () => {
    assert.equal(seesFeed("guide", "ledere"), false);
    assert.equal(seesFeed("leader", "ledere"), true);
    assert.equal(seesFeed("admin", "ledere"), true);
  });
});
