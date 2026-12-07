-- Group app: public news and events, plus leader-only resources, RSVPs and chat.

create table if not exists profiles (
  user_id      text primary key references "user" ("id") on delete cascade,
  display_name text not null,
  email        text not null,
  role         text not null check (role in ('pending', 'leader', 'admin')),
  created_at   timestamptz not null default now()
);

create index if not exists profiles_role_idx on profiles (role);

create table if not exists settings (
  key   text primary key,
  value text not null
);

create table if not exists photos (
  id          serial primary key,
  src         text not null,
  caption     text not null default '',
  placement   text not null default 'gallery' check (placement in ('hero', 'gallery')),
  sort_order  integer not null default 0,
  created_by  text not null default 'seed',
  created_at  timestamptz not null default now()
);

create table if not exists announcements (
  id          serial primary key,
  title       text not null,
  body        text not null,
  posted_on   date not null,
  image       text,
  created_by  text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists announcements_posted_idx on announcements (posted_on desc, id desc);

create table if not exists events (
  id          serial primary key,
  title       text not null,
  starts_on   date not null,
  starts_at   text not null,
  ends_at     text not null default '',
  location    text not null,
  summary     text not null default '',
  details     text not null default '',
  image       text,
  created_by  text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists events_starts_on_idx on events (starts_on, starts_at);

create table if not exists rsvps (
  id          serial primary key,
  event_id    integer not null references events (id) on delete cascade,
  name        text not null,
  status      text not null check (status in ('kommer', 'kanskje', 'kan-ikke')),
  note        text not null default '',
  created_by  text not null,
  created_at  timestamptz not null default now()
);

create index if not exists rsvps_event_idx on rsvps (event_id);

create table if not exists resources (
  id           serial primary key,
  title        text not null,
  description  text not null default '',
  link         text,
  note         text not null default '',
  file_name    text,
  file_mime    text,
  file_data    text,
  created_by   text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists messages (
  id          serial primary key,
  user_id     text not null,
  author      text not null,
  body        text not null,
  created_at  timestamptz not null default now()
);

insert into settings (key, value) values
  ('kicker', 'Torsdag kl. 18.00 · 13–18 år'),
  ('title', 'Velkommen til Åkerblink'),
  ('body', $welcome$Åkerblink er et åpent fellesskap for ungdom mellom 13 og 18 år. Vi møtes hver torsdag kl. 18.00–20.30 i Åkerblink-huset, Tunveien 8 i Nygrend. Her er det spill, samtaler, aktiviteter og plass til å bare være sammen. Nye fjes er alltid velkomne — ta med en venn, eller kom innom alene.$welcome$),
  (
    'hero',
    $hero$[{"id":"script","text":"Et sted å høre til","x":6,"y":52,"color":"#f7fbff","style":"script"},{"id":"title","text":"Åkerblink","x":6,"y":64,"color":"#f7fbff","style":"title"},{"id":"lead","text":"Åpent for ungdom 13–18 år. Torsdag kl. 18.00–20.30.","x":6,"y":78,"color":"#f7fbff","style":"text"},{"id":"age","text":"13–18 år","x":6,"y":90,"color":"#f7fbff","style":"chip"},{"id":"time","text":"Torsdag kl. 18.00","x":28,"y":90,"color":"#f7fbff","style":"chip"},{"id":"place","text":"Åkerblink-huset","x":54,"y":90,"color":"#f7fbff","style":"chip"}]$hero$
  )
on conflict (key) do nothing;

insert into photos (src, caption, placement, sort_order, created_by) values
  ('/photos/hero.svg', 'Eksempelbilde — bytt ut med deres eget', 'hero', 0, 'seed'),
  ('/photos/gallery-1.svg', 'Eksempelbilde 1', 'gallery', 1, 'seed'),
  ('/photos/gallery-2.svg', 'Eksempelbilde 2', 'gallery', 2, 'seed'),
  ('/photos/gallery-3.svg', 'Eksempelbilde 3', 'gallery', 3, 'seed'),
  ('/photos/gallery-4.svg', 'Eksempelbilde 4', 'gallery', 4, 'seed'),
  ('/photos/gallery-5.svg', 'Eksempelbilde 5', 'gallery', 5, 'seed');

insert into announcements (title, body, posted_on, image, created_by) values
  (
    'Velkommen til nye',
    $news$Åkerblink er et åpent fellesskap for ungdom mellom 13 og 18 år. Vi møtes hver torsdag i Åkerblink-huset. Er du ny, kan du komme denne torsdagen. Se kalenderen for tidspunktet. Ta gjerne med en venn, eller kom innom alene.$news$,
    (timezone('Europe/Oslo', now()))::date + 5,
    '/photos/hero.svg',
    'seed'
  ),
  (
    'Påmelding til spillkveld',
    $news$Spillkvelden er åpen for alle mellom 13 og 18 år. Det blir brettspill og konsoller. Du trenger ikke melde deg på — bare møt opp. Se kalenderen for tid og sted.$news$,
    (timezone('Europe/Oslo', now()))::date + 12,
    '/photos/gallery-1.svg',
    'seed'
  ),
  (
    'Pizza og quiz',
    $news$Vi samles til pizza og quiz i salen. Dere spiller i lag, og venner er velkomne med. Se kalenderen for tid og sted.$news$,
    (timezone('Europe/Oslo', now()))::date + 19,
    '/photos/gallery-2.svg',
    'seed'
  ),
  (
    'Sesongavslutningen nærmer seg',
    $news$Sesongavslutningen står i kalenderen. Det blir mat og aktiviteter, og en litt større kveld enn vanlig. Mer informasjon kommer senere.$news$,
    (timezone('Europe/Oslo', now()))::date + 45,
    '/photos/gallery-5.svg',
    'seed'
  );

insert into events (title, starts_on, starts_at, ends_at, location, summary, details, image, created_by) values
  (
    'Torsdagssamling',
    (timezone('Europe/Oslo', now()))::date + 5,
    '18:00',
    '20:30',
    'Åkerblink-huset, Tunveien 8, Nygrend',
    'Vanlig torsdagssamling med spill, samtale og et kort program.',
    $det$Sjekk at lokalet er åpent og at lysene virker.
Sett frem stoler og de spillene som skal brukes.
Ha en kort samling, og rydd før dere låser.$det$,
    '/photos/hero.svg',
    'seed'
  ),
  (
    'Spillkveld',
    (timezone('Europe/Oslo', now()))::date + 12,
    '18:00',
    '21:00',
    'Åkerblink-huset, Tunveien 8, Nygrend',
    'Brettspill og konsoller. Stikk innom — ingen påmelding.',
    $det$Sett frem brettspill og kontroller.
Sjekk at skjerm og lyd virker.
Rydd utstyr tilbake etter kvelden.$det$,
    '/photos/gallery-1.svg',
    'seed'
  ),
  (
    'Pizza og quiz',
    (timezone('Europe/Oslo', now()))::date + 19,
    '18:00',
    '20:30',
    'Åkerblink-huset, Tunveien 8, Nygrend',
    'Pizza i salen og quiz i lag.',
    $det$Dekk bord i salen.
Del inn i lag når folk har kommet.
Rydd og kast restavfall før dere låser.$det$,
    '/photos/gallery-2.svg',
    'seed'
  ),
  (
    'Sesongavslutning',
    (timezone('Europe/Oslo', now()))::date + 45,
    '17:00',
    '21:00',
    'Åkerblink-huset, Tunveien 8, Nygrend',
    'En litt større kveld med mat og aktiviteter når sesongen er slutt.',
    $det$Dekk til mat og aktiviteter i salen.
Ha en enkel kjøreplan klar for kvelden.
Rydd grundig før dere låser.$det$,
    '/photos/gallery-5.svg',
    'seed'
  );

insert into resources (title, description, link, note, created_by) values
  (
    'Huskeliste for kveldsvakter',
    'Kort huskeliste for den som har kveldsvakt. Bytt ut med deres egne rutiner.',
    null,
    $note$Åpne lokalet og slå på lys.
Sett frem stoler og spill.
Ta imot de som kommer.
Rydd, slå av lys og lås.$note$,
    'seed'
  ),
  (
    'Åkerblink nærmiljølag',
    'Lenke til nærmiljølagets nettside (eksempel).',
    'https://akerblink.example.com/',
    '',
    'seed'
  );
