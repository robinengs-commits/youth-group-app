import { parseFeed, type FeedLevel } from "./access.ts";
import { PAST_UNPUBLISHED, isNewsExpired, normalizePostedOn } from "./news-status.ts";

export interface NewsDb {
  query<T>(text: string, params?: unknown[]): Promise<T[]>;
}

export type NewsWriteResult = {
  id: number;
  title: string;
  audience: FeedLevel;
  published: boolean;
  expired: boolean;
  reason: string | null;
  /** True only when the row is still published after the guarded write. */
  notify: boolean;
};

type Stored = {
  id: unknown;
  title: string;
  audience: string;
  published: unknown;
  posted_on: unknown;
  previous_audience?: string | null;
  previous_published?: unknown;
};

function flag(value: unknown) {
  return value === true || value === "t" || value === "true" || value === 1;
}

function outcome(row: Stored, requested: FeedLevel, today: string): NewsWriteResult {
  const postedOn = normalizePostedOn(row.posted_on);
  const audience = parseFeed(row.audience);
  const expired = isNewsExpired(postedOn, today);
  const published = flag(row.published) && audience !== "skjult" && !expired;
  const previous = row.previous_audience == null ? null : parseFeed(row.previous_audience);
  const wasPublished = row.previous_published == null ? false : flag(row.previous_published);
  const reason = expired && (requested !== "skjult" || audience === "skjult") ? PAST_UNPUBLISHED : null;
  const notify = published && (previous === null || previous !== audience || !wasPublished);
  return {
    id: Number(row.id),
    title: row.title,
    audience,
    published,
    expired,
    reason,
    notify,
  };
}

const RETURNING = `a.id, a.title, a.audience, a.published, to_char(a.posted_on, 'YYYY-MM-DD') as posted_on`;

export async function publishNewsRow(
  db: NewsDb,
  input: { id: number; audience: FeedLevel; today: string },
): Promise<NewsWriteResult> {
  const today = normalizePostedOn(input.today);
  const rows = await db.query<Stored>(
    `with previous as (
       select id, audience, published from announcements where id = $1
     )
     update announcements a
     set audience = case when a.posted_on < $3::date then a.audience else $2 end,
         published = case when a.posted_on < $3::date then false else $2 <> 'skjult' end,
         updated_at = now()
     from previous
     where a.id = previous.id
     returning ${RETURNING}, previous.audience as previous_audience, previous.published as previous_published`,
    [input.id, input.audience, today],
  );
  const row = rows[0];
  if (!row) throw new Error("Fant ikke kunngjøringen");
  return outcome(row, input.audience, today);
}

export async function saveNewsRow(
  db: NewsDb,
  input: {
    id: number | null;
    title: string;
    body: string;
    postedOn: string;
    image: string | null | "keep";
    audience: FeedLevel;
    today: string;
    userId: string;
  },
): Promise<NewsWriteResult> {
  const today = normalizePostedOn(input.today);
  const postedOn = normalizePostedOn(input.postedOn);
  if (!postedOn) throw new Error("Ugyldig dato");
  const keep = input.image === "keep";
  const image = keep ? null : input.image;
  if (input.id) {
    const rows = await db.query<Stored>(
      `with previous as (
         select id, audience, published from announcements where id = $1
       )
       update announcements a
       set title = $2,
           body = $3,
           posted_on = $4::date,
           image = case when $5::boolean then a.image else $6 end,
           audience = case when $4::date < $8::date then a.audience else $7 end,
           published = case when $4::date < $8::date then false else $7 <> 'skjult' end,
           updated_at = now()
       from previous
       where a.id = previous.id
       returning ${RETURNING}, previous.audience as previous_audience, previous.published as previous_published`,
      [input.id, input.title, input.body, postedOn, keep, image, input.audience, today],
    );
    const row = rows[0];
    if (!row) throw new Error("Fant ikke kunngjøringen");
    return outcome(row, input.audience, today);
  }
  const rows = await db.query<Stored>(
    `insert into announcements (title, body, posted_on, image, created_by, published, audience)
     values (
       $1, $2, $3::date, $4, $5,
       case when $3::date < $7::date then false else $6 <> 'skjult' end,
       $6
     )
     returning id, title, audience, published, to_char(posted_on, 'YYYY-MM-DD') as posted_on, null::text as previous_audience, null::boolean as previous_published`,
    [input.title, input.body, postedOn, image, input.userId, input.audience, today],
  );
  const row = rows[0];
  if (!row) throw new Error("Fant ikke kunngjøringen");
  return outcome(row, input.audience, today);
}
