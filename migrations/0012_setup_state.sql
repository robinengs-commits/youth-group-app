-- One-time first-admin setup. Claimed stays true forever, even if every admin is later removed.
-- Seed claimed only when a profile is already role = 'admin'. Pending or other roles do not count.

create table if not exists setup_state (
  id boolean primary key default true check (id),
  claimed boolean not null,
  claimed_at timestamptz
);

insert into setup_state (id, claimed, claimed_at)
select
  true,
  exists (select 1 from profiles where role = 'admin'),
  case
    when exists (select 1 from profiles where role = 'admin') then now()
    else null
  end
where not exists (select 1 from setup_state);

create table if not exists setup_attempts (
  user_id text primary key references "user" ("id") on delete cascade,
  failures integer not null default 0,
  locked_until timestamptz
);
