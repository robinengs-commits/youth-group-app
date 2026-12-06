import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, it, before } from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PAST_UNPUBLISHED } from "./news-status.ts";
import { publishNewsRow, saveNewsRow, type NewsDb } from "./news-write.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const TODAY = "2026-11-21";
const PAST = "2026-11-20";
const FUTURE = "2026-12-18";

let db: NewsDb;

async function insert(postedOn: string, audience = "skjult") {
  const rows = await db.query<{ id: number }>(
    `insert into announcements (title, body, posted_on, created_by, published, audience)
     values ('Tittel', 'Tekst', $1::date, 'test', $2 <> 'skjult', $2)
     returning id`,
    [postedOn, audience],
  );
  return Number(rows[0].id);
}

async function stored(id: number) {
  const rows = await db.query<{ audience: string; published: boolean; posted_on: string }>(
    `select audience, published, to_char(posted_on, 'YYYY-MM-DD') as posted_on from announcements where id = $1`,
    [id],
  );
  return rows[0];
}

describe("news writes", () => {
  before(async () => {
    const pg = new PGlite();
    await pg.waitReady;
    const names = (await readdir(`${root}/migrations`)).filter((name) => name.endsWith(".sql")).sort();
    for (const name of names) {
      await pg.exec(await readFile(`${root}/migrations/${name}`, "utf8"));
    }
    db = {
      async query<T>(text: string, params?: unknown[]) {
        const result = await pg.query<T>(text, params);
        return result.rows;
      },
    };
  });

  it("keeps a past-dated publish unpublished, explains why, and does not ask for a push", async () => {
    const id = await insert(PAST, "skjult");
    const result = await publishNewsRow(db, { id, audience: "alle", today: TODAY });
    assert.equal(result.published, false);
    assert.equal(result.audience, "skjult");
    assert.equal(result.expired, true);
    assert.equal(result.reason, PAST_UNPUBLISHED);
    assert.equal(result.notify, false);
    const row = await stored(id);
    assert.equal(row.audience, "skjult");
    assert.equal(row.published, false);
  });

  it("publishes after the date moves to today, and unpublishes again if it moves back", async () => {
    const id = await insert(PAST, "alle");
    const blocked = await saveNewsRow(db, {
      id,
      title: "Tittel",
      body: "Tekst",
      postedOn: PAST,
      image: "keep",
      audience: "alle",
      today: TODAY,
      userId: "test",
    });
    assert.equal(blocked.published, false);
    assert.equal(blocked.notify, false);
    assert.equal(blocked.reason, PAST_UNPUBLISHED);

    const published = await saveNewsRow(db, {
      id,
      title: "Tittel",
      body: "Tekst",
      postedOn: TODAY,
      image: "keep",
      audience: "alle",
      today: TODAY,
      userId: "test",
    });
    assert.equal(published.published, true);
    assert.equal(published.audience, "alle");
    assert.equal(published.reason, null);
    assert.equal(published.notify, true);
    assert.equal((await stored(id)).audience, "alle");

    const again = await publishNewsRow(db, { id, audience: "helper", today: TODAY });
    assert.equal(again.published, true);
    assert.equal(again.audience, "helper");
    assert.equal(again.notify, true);

    const pastAgain = await saveNewsRow(db, {
      id,
      title: "Tittel",
      body: "Tekst",
      postedOn: PAST,
      image: "keep",
      audience: "alle",
      today: TODAY,
      userId: "test",
    });
    assert.equal(pastAgain.published, false);
    assert.equal(pastAgain.audience, "helper");
    assert.equal(pastAgain.notify, false);
    assert.equal((await stored(id)).audience, "helper");
  });

  it("lets the date check inside the write beat a date that changed underneath", async () => {
    const id = await insert(FUTURE, "skjult");
    await Promise.all([
      saveNewsRow(db, {
        id,
        title: "Tittel",
        body: "Tekst",
        postedOn: PAST,
        image: "keep",
        audience: "alle",
        today: TODAY,
        userId: "test",
      }),
      publishNewsRow(db, { id, audience: "alle", today: TODAY }),
    ]);
    const row = await stored(id);
    assert.equal(row.posted_on, PAST);
    assert.equal(row.audience, "skjult");
    assert.equal(row.published, false);
    const direct = await insert(PAST, "skjult");
    await db.query(`update announcements set posted_on = $1::date where id = $2`, [PAST, direct]);
    const result = await publishNewsRow(db, { id: direct, audience: "alle", today: TODAY });
    assert.equal(result.audience, "skjult");
    assert.equal(result.notify, false);
    assert.equal((await stored(direct)).audience, "skjult");
  });

  it("keeps a stored visible audience when an expired post is saved, and pushes when it is later published", async () => {
    const id = await insert(PAST, "alle");
    const expired = await saveNewsRow(db, {
      id,
      title: "Ny tittel",
      body: "Ny tekst",
      postedOn: PAST,
      image: "keep",
      audience: "skjult",
      today: TODAY,
      userId: "test",
    });
    assert.equal(expired.published, false);
    assert.equal(expired.notify, false);
    assert.equal(expired.reason, null);
    assert.equal((await stored(id)).audience, "alle");

    const moved = await saveNewsRow(db, {
      id,
      title: "Ny tittel",
      body: "Ny tekst",
      postedOn: TODAY,
      image: "keep",
      audience: "alle",
      today: TODAY,
      userId: "test",
    });
    assert.equal(moved.published, true);
    assert.equal(moved.audience, "alle");
    assert.equal(moved.notify, true);
    assert.equal(moved.reason, null);

    const switched = await saveNewsRow(db, {
      id,
      title: "Ny tittel",
      body: "Ny tekst",
      postedOn: TODAY,
      image: "keep",
      audience: "helper",
      today: TODAY,
      userId: "test",
    });
    assert.equal(switched.published, true);
    assert.equal(switched.audience, "helper");
    assert.equal(switched.notify, true);
  });

  it("stores the requested audience on a new past-dated post without publishing it", async () => {
    const created = await saveNewsRow(db, {
      id: null,
      title: "Ny",
      body: "Tekst",
      postedOn: PAST,
      image: null,
      audience: "guide",
      today: TODAY,
      userId: "test",
    });
    assert.equal(created.published, false);
    assert.equal(created.notify, false);
    assert.equal(created.reason, PAST_UNPUBLISHED);
    assert.equal((await stored(created.id)).audience, "guide");
  });

  it("explains an unchanged save of an expired unpublished post", async () => {
    const id = await insert(PAST, "skjult");
    const result = await saveNewsRow(db, {
      id,
      title: "Tittel",
      body: "Tekst",
      postedOn: PAST,
      image: "keep",
      audience: "skjult",
      today: TODAY,
      userId: "test",
    });
    assert.equal(result.published, false);
    assert.equal(result.notify, false);
    assert.equal(result.audience, "skjult");
    assert.equal(result.reason, PAST_UNPUBLISHED);
    assert.equal((await stored(id)).audience, "skjult");
  });

  it("keeps a deliberately hidden post unpublished when its date moves to today", async () => {
    const id = await insert(PAST, "skjult");
    const result = await saveNewsRow(db, {
      id,
      title: "Tittel",
      body: "Tekst",
      postedOn: TODAY,
      image: "keep",
      audience: "skjult",
      today: TODAY,
      userId: "test",
    });
    assert.equal(result.published, false);
    assert.equal(result.notify, false);
    assert.equal(result.reason, null);
    assert.equal((await stored(id)).audience, "skjult");
  });

  it("rejects an impossible date instead of a database error", async () => {
    await assert.rejects(
      () =>
        saveNewsRow(db, {
          id: null,
          title: "Tittel",
          body: "Tekst",
          postedOn: "2026-02-31",
          image: null,
          audience: "alle",
          today: TODAY,
          userId: "test",
        }),
      /Ugyldig dato/,
    );
  });

  it("does not warn when the leader explicitly keeps a post unpublished", async () => {
    const id = await insert(FUTURE, "alle");
    const result = await publishNewsRow(db, { id, audience: "skjult", today: TODAY });
    assert.equal(result.published, false);
    assert.equal(result.reason, null);
    assert.equal(result.notify, false);
  });
});
