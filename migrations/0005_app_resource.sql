insert into resources (title, description, link, note, created_by)
select
  'Slik bruker du Your Group som app',
  'Legg siden på hjemskjermen og slå på varsler.',
  null,
  $note$iPhone
1. Åpne appen i Safari.
2. Trykk Del, og velg Legg til på Hjem-skjerm.
3. Åpne ikonet fra hjemskjermen.
4. Trykk bjella øverst og velg Tillat.

Android
1. Åpne appen i Chrome.
2. Trykk menyen og velg Installer app, eller Legg til på startskjermen.
3. Åpne ikonet.
4. Trykk bjella øverst og velg Tillat.

Varsler kommer når en nyhet publiseres, og når et åpent arrangement legges inn.$note$,
  'seed'
where not exists (
  select 1 from resources where title = 'Slik bruker du Your Group som app'
);
