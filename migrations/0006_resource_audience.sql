alter table resources
  add column if not exists audience text not null default 'alle';

do $$
begin
  alter table resources
    add constraint resources_audience_check check (audience in ('alle', 'ledere'));
exception
  when duplicate_object then null;
end $$;
