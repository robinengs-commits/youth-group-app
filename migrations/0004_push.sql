-- Arrangement kan være for alle, eller bare for ledere.
-- Push-abonnement er enten offentlige eller leder (ledere får begge).

alter table events
  add column if not exists audience text not null default 'alle';

do $$
begin
  alter table events
    add constraint events_audience_check check (audience in ('alle', 'ledere'));
exception
  when duplicate_object then null;
end $$;

create table if not exists push_subscriptions (
  id         serial primary key,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  scope      text not null check (scope in ('public', 'leader')),
  user_id    text,
  created_at timestamptz not null default now()
);
