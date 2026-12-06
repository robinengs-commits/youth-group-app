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
  ('kicker', 'Ukentlig samling · for ungdom'),
  ('title', 'Velkommen til Your Group'),
  ('body', 'Your Group er et fellesskap for ungdom. Bytt ut denne teksten med en kort presentasjon av gruppen deres, når dere møtes og hvem som er velkommen.')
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
    'Vi sees neste uke',
    'Eksempelnyhet: neste samling er tirsdag 12. januar kl. 18.00. Ledere kan redigere eller slette den under Ledelse → Kunngjøringer.',
    '2027-01-04',
    '/photos/hero.svg',
    'seed'
  ),
  (
    'Eksempel: sommeravslutning',
    'Dette er en eksempelnyhet om et kommende arrangement. Bytt ut tekst, dato og bilde.',
    '2027-01-04',
    '/photos/gallery-5.svg',
    'seed'
  );

insert into events (title, starts_on, starts_at, ends_at, location, summary, details, image, created_by) values
  (
    'Ukentlig samling',
    '2027-01-12',
    '18:00',
    '21:00',
    'Your Venue, Example Street 1',
    'Eksempelarrangement: samling, aktiviteter og sosialt fellesskap.',
    'Eksempel på detaljer kun for ledere. Bytt ut eller slett.',
    '/photos/hero.svg',
    'seed'
  ),
  (
    'Ukentlig samling',
    '2027-01-19',
    '18:00',
    '21:00',
    'Your Venue, Example Street 1',
    'Eksempelarrangement med aktiviteter.',
    'Eksempel på detaljer kun for ledere.',
    '/photos/gallery-1.svg',
    'seed'
  ),
  (
    'Ukentlig samling',
    '2027-01-26',
    '18:00',
    '21:00',
    'Your Venue, Example Street 1',
    'Eksempelarrangement. Alle er velkommen.',
    'Eksempel på detaljer kun for ledere.',
    '/photos/gallery-2.svg',
    'seed'
  ),
  (
    'Eksempel: sommeravslutning',
    '2027-06-15',
    '17:00',
    '21:00',
    'Your Venue, Example Street 1',
    'Eksempel på et større arrangement.',
    'Eksempel på detaljer kun for ledere. Påmeldte vises i RSVP-listen under.',
    '/photos/gallery-5.svg',
    'seed'
  );

insert into resources (title, description, link, note, created_by) values
  (
    'Eksempel: huskeliste for ledere',
    'En kort eksempelliste for ledere. Bytt ut innholdet.',
    null,
    'Skriv deres egne rutiner her.',
    'seed'
  ),
  (
    'Your Organization',
    'Lenke til organisasjonens nettside (eksempel).',
    'https://example.com/',
    '',
    'seed'
  );
