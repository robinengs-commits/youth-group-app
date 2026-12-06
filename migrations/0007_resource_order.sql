alter table resources drop constraint if exists resources_audience_check;
alter table resources
  add constraint resources_audience_check check (audience in ('alle', 'ledere', 'skjult'));

alter table resources
  add column if not exists sort_order integer not null default 0;

update resources set sort_order = id where sort_order = 0;
