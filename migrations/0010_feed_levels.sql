-- Drop the old audience rules before rewriting "ledere" to "leader".
-- Postgres rejects the update while the previous check is still in place.
do $$
declare r record;
begin
  for r in
    select c.conname, t.relname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and c.contype = 'c'
      and t.relname in ('events', 'resources', 'announcements', 'push_subscriptions')
      and pg_get_constraintdef(c.oid) ~ '(audience|scope)'
  loop
    execute format('alter table %I drop constraint %I', r.relname, r.conname);
  end loop;
end $$;

update events set audience = 'leader' where audience = 'ledere';
update resources set audience = 'leader' where audience = 'ledere';

alter table events drop constraint if exists events_audience_check;
alter table events
  add constraint events_audience_check
  check (audience in ('alle', 'helper', 'guide', 'leader', 'skjult'));

alter table resources drop constraint if exists resources_audience_check;
alter table resources
  add constraint resources_audience_check
  check (audience in ('alle', 'helper', 'guide', 'leader', 'skjult'));

alter table announcements
  add column if not exists audience text not null default 'alle';

update announcements set audience = 'skjult' where published = false;
update announcements set audience = 'alle' where published = true and (audience is null or audience = 'alle' or audience = 'ledere');

alter table announcements drop constraint if exists announcements_audience_check;
alter table announcements
  add constraint announcements_audience_check
  check (audience in ('alle', 'helper', 'guide', 'leader', 'skjult'));

alter table push_subscriptions drop constraint if exists push_subscriptions_scope_check;
alter table push_subscriptions
  add constraint push_subscriptions_scope_check
  check (scope in ('public', 'helper', 'guide', 'leader', 'admin'));
