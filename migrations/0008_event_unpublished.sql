alter table events drop constraint if exists events_audience_check;
alter table events
  add constraint events_audience_check check (audience in ('alle', 'ledere', 'skjult'));
