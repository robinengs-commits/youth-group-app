-- Rolling-hour log of wrong setup codes. Do not rewrite 0012.

create table if not exists setup_failures (
  id        serial primary key,
  failed_at timestamptz not null
);

create index if not exists setup_failures_failed_at_idx on setup_failures (failed_at);
