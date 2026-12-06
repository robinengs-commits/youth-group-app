-- Kunngjøringer kan være publisert eller avpublisert.
-- Datoen er arrangementdatoen: når den er passert, avpubliseres saken.

alter table announcements
  add column if not exists published boolean not null default true;

update announcements
set posted_on = '2027-01-12'
where title = 'Vi sees neste uke' and posted_on = '2027-01-04';

update announcements
set posted_on = '2027-06-15'
where title = 'Eksempel: sommeravslutning' and posted_on = '2027-01-04';
