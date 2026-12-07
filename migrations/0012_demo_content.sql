-- Replace leftover placeholder seed rows on databases that already applied
-- the original 0002/0005. A fresh database that already has the Åkerblink
-- seed is left unchanged: these statements only match the old copy.

update settings
set value = 'Torsdag kl. 18.00 · 13–18 år'
where key = 'kicker' and value = 'Ukentlig samling · for ungdom';

update settings
set value = 'Velkommen til Åkerblink'
where key = 'title' and value = 'Velkommen til Your Group';

update settings
set value = $welcome$Åkerblink er et åpent fellesskap for ungdom mellom 13 og 18 år. Vi møtes hver torsdag kl. 18.00–20.30 i Åkerblink-huset, Tunveien 8 i Nygrend. Her er det spill, samtaler, aktiviteter og plass til å bare være sammen. Nye fjes er alltid velkomne — ta med en venn, eller kom innom alene.$welcome$
where key = 'body' and value like 'Your Group er et fellesskap%';

insert into settings (key, value)
select
  'hero',
  $hero$[{"id":"script","text":"Et sted å høre til","x":6,"y":52,"color":"#f7fbff","style":"script"},{"id":"title","text":"Åkerblink","x":6,"y":64,"color":"#f7fbff","style":"title"},{"id":"lead","text":"Åpent for ungdom 13–18 år. Torsdag kl. 18.00–20.30.","x":6,"y":78,"color":"#f7fbff","style":"text"},{"id":"age","text":"13–18 år","x":6,"y":90,"color":"#f7fbff","style":"chip"},{"id":"time","text":"Torsdag kl. 18.00","x":28,"y":90,"color":"#f7fbff","style":"chip"},{"id":"place","text":"Åkerblink-huset","x":54,"y":90,"color":"#f7fbff","style":"chip"}]$hero$
where not exists (select 1 from settings where key = 'hero')
   or exists (
     select 1 from settings
     where key = 'hero'
       and (
         value like '%Your Group%'
         or value like '%ditt slagord her%'
         or value like '%Your Venue%'
       )
   )
on conflict (key) do update set value = excluded.value;

with removed as (
  delete from announcements
  where created_by = 'seed'
    and title in ('Vi sees neste uke', 'Eksempel: sommeravslutning')
  returning id
)
insert into announcements (title, body, posted_on, image, created_by)
select v.title, v.body, (timezone('Europe/Oslo', now()))::date + v.offset_days, v.image, 'seed'
from (
  values
    (
      'Velkommen til nye'::text,
      $news$Åkerblink er et åpent fellesskap for ungdom mellom 13 og 18 år. Vi møtes hver torsdag i Åkerblink-huset. Er du ny, kan du komme denne torsdagen. Se kalenderen for tidspunktet. Ta gjerne med en venn, eller kom innom alene.$news$,
      5,
      '/photos/hero.svg'
    ),
    (
      'Påmelding til spillkveld',
      $news$Spillkvelden er åpen for alle mellom 13 og 18 år. Det blir brettspill og konsoller. Du trenger ikke melde deg på — bare møt opp. Se kalenderen for tid og sted.$news$,
      12,
      '/photos/gallery-1.svg'
    ),
    (
      'Pizza og quiz',
      $news$Vi samles til pizza og quiz i salen. Dere spiller i lag, og venner er velkomne med. Se kalenderen for tid og sted.$news$,
      19,
      '/photos/gallery-2.svg'
    ),
    (
      'Sesongavslutningen nærmer seg',
      $news$Sesongavslutningen står i kalenderen. Det blir mat og aktiviteter, og en litt større kveld enn vanlig. Mer informasjon kommer senere.$news$,
      45,
      '/photos/gallery-5.svg'
    )
) as v(title, body, offset_days, image)
where exists (select 1 from removed);

with removed as (
  delete from events
  where created_by = 'seed'
    and (
      title in ('Ukentlig samling', 'Eksempel: sommeravslutning')
      or location = 'Your Venue, Example Street 1'
    )
  returning id
)
insert into events (title, starts_on, starts_at, ends_at, location, summary, details, image, created_by)
select
  v.title,
  (timezone('Europe/Oslo', now()))::date + v.offset_days,
  v.starts_at,
  v.ends_at,
  'Åkerblink-huset, Tunveien 8, Nygrend',
  v.summary,
  v.details,
  v.image,
  'seed'
from (
  values
    (
      'Torsdagssamling'::text,
      5,
      '18:00',
      '20:30',
      'Vanlig torsdagssamling med spill, samtale og et kort program.',
      $det$Sjekk at lokalet er åpent og at lysene virker.
Sett frem stoler og de spillene som skal brukes.
Ha en kort samling, og rydd før dere låser.$det$,
      '/photos/hero.svg'
    ),
    (
      'Spillkveld',
      12,
      '18:00',
      '21:00',
      'Brettspill og konsoller. Stikk innom — ingen påmelding.',
      $det$Sett frem brettspill og kontroller.
Sjekk at skjerm og lyd virker.
Rydd utstyr tilbake etter kvelden.$det$,
      '/photos/gallery-1.svg'
    ),
    (
      'Pizza og quiz',
      19,
      '18:00',
      '20:30',
      'Pizza i salen og quiz i lag.',
      $det$Dekk bord i salen.
Del inn i lag når folk har kommet.
Rydd og kast restavfall før dere låser.$det$,
      '/photos/gallery-2.svg'
    ),
    (
      'Sesongavslutning',
      45,
      '17:00',
      '21:00',
      'En litt større kveld med mat og aktiviteter når sesongen er slutt.',
      $det$Dekk til mat og aktiviteter i salen.
Ha en enkel kjøreplan klar for kvelden.
Rydd grundig før dere låser.$det$,
      '/photos/gallery-5.svg'
    )
) as v(title, offset_days, starts_at, ends_at, summary, details, image)
where exists (select 1 from removed);

update resources
set
  title = 'Huskeliste for kveldsvakter',
  description = 'Kort huskeliste for den som har kveldsvakt. Bytt ut med deres egne rutiner.',
  note = $note$Åpne lokalet og slå på lys.
Sett frem stoler og spill.
Ta imot de som kommer.
Rydd, slå av lys og lås.$note$
where created_by = 'seed' and title = 'Eksempel: huskeliste for ledere';

update resources
set
  title = 'Åkerblink nærmiljølag',
  description = 'Lenke til nærmiljølagets nettside (eksempel).',
  link = 'https://akerblink.example.com/'
where created_by = 'seed'
  and title = 'Your Organization'
  and link = 'https://example.com/';

update resources
set title = 'Slik bruker du Åkerblink som app'
where created_by = 'seed' and title = 'Slik bruker du Your Group som app';
