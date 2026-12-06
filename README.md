# Youth Group App

A website and app template for a community or youth group. Visitors see the
group's front page, news and calendar. Leaders sign in to a private area where
they manage content, events, sign-ups, resources, roles and a team chat. The
app can be installed on a phone's home screen and can send push notifications.

Everything you see on a fresh install is placeholder content ("Your Group",
example.com, sample events and placeholder images). Replace it with your own.
The user interface text is in Norwegian (bokmål).

## Features

- **Public front page** with a hero image, a short introduction, the next
  event and a photo gallery. Leaders edit it from *Ledelse → Forside*.
- **News** (`/nyheter`): announcements with an image, a publish date and a
  visibility level (published or unpublished, plus audience levels).
- **Calendar** (`/kalender`): upcoming events with details and RSVPs.
- **Leader area** (`/ledelse`): manage the front page, news, events,
  resources (links and files), roles and access.
- **Roles and access**: new accounts start as *pending*. The first
  administrator claims that role with a setup code (see First-time setup).
  Admins then approve others and assign roles (for example helper, guide,
  leader, admin).
- **Team chat** for signed-in leaders.
- **Installable PWA with web push**: notifications when news is published or
  an open event is added.

## Stack

- [TanStack Start](https://tanstack.com/start) + React 19, file-based routes
  in `src/routes/`
- Vite, Tailwind CSS
- [Better Auth](https://www.better-auth.com/) for sign-in (email/password
  locally, optional federated OIDC sign-in)
- Postgres in production (`DATABASE_URL`), with an in-process
  [PGlite](https://pglite.dev/) database for local development
- SQL migrations in `migrations/`
- `web-push` for notifications
- Node's built-in test runner, plus Playwright for UI tests

## Project layout

| Path | What it holds |
| --- | --- |
| `src/routes/` | Pages: front page, news, calendar, login, chat, leader area |
| `src/components/` | Shared UI (shell, cards, news board, notify button, …) |
| `src/lib/group/` | Domain logic: events, news, RSVPs, resources, people, push, access rules |
| `src/lib/auth/` | Sign-in, sessions and auth middleware |
| `src/lib/db.ts` | Database connection (Postgres or PGlite) |
| `migrations/` | Database schema and sample seed data |
| `public/` | Static files, including placeholder photos in `public/photos/` |
| `scripts/` | Dev, build, migration and helper scripts (with tests) |

## Getting started

Requirements: Node.js 22 or newer and npm.

```bash
npm ci
cp .env.example .env   # optional, every value can stay empty locally
npm run dev            # http://localhost:8080
```

Without `DATABASE_URL` the app uses PGlite in memory and applies the
migrations itself, including the sample content. Create an account on
`/login`. To give an account admin rights, list it in `GROUP_OWNER_IDS` and run
`node scripts/bootstrap-owner.mjs` against your database, or change the role in
the `profiles` table.

## First-time setup

The person who installs the app can become the first administrator by signing
in and opening `/oppsett`. They enter a setup code that the installer chose
and stored in the server-only environment variable `SETUP_CODE`. The code is
never sent to the browser. `SETUP_CODE` must be at least 12 characters after
trimming. If it is unset, empty, or shorter than that, setup is off.

Setup stays open only until that first administrator is claimed. After that,
`/oppsett` stays closed, even if every administrator is later removed.

Too many wrong codes lock that user for a while. Fifty wrong codes across all
accounts in a rolling hour pause setup until those failures fall outside the
hour. A claim is also refused if an administrator already exists.

`GROUP_OWNER_IDS` and `node scripts/bootstrap-owner.mjs` remain the other way
to promote a known account.

## Environment variables

All variables are listed in `.env.example`. Never commit a real `.env`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string for production. `npm run build` runs migrations when it is set. |
| `BETTER_AUTH_SECRET` | Session signing secret in production. |
| `BETTER_AUTH_URL` | Public URL of the deployed app. |
| `VITE_AUTH_ENABLED` | Set to `false` to turn sign-in off everywhere. |
| `GROK_AUTH_ISSUER`, `GROK_AUTH_CLIENT_ID`, `GROK_AUTH_CLIENT_SECRET` | Optional federated OIDC sign-in. |
| `GROK_PREVIEW_CLIENT_SECRET` | Secret for the shared live-preview OAuth client. Only needed for hosted live previews. |
| `GROUP_OWNER_IDS` | Comma-separated `provider:accountId` pairs promoted to admin by `scripts/bootstrap-owner.mjs`. |
| `SETUP_CODE` | Server-only one-time code for the first administrator. At least 12 characters. Empty or shorter disables setup. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web push keys. Generated automatically when empty. |
| `VAPID_SUBJECT` | Contact for push services, for example `mailto:admin@example.com`. |
| `VITE_PUBLIC_HOSTNAME` | Public hostname, used for share cards and PWA metadata. |

## Scripts

```bash
npm run dev         # dev server on port 8080
npm run build       # production build (+ migrations when DATABASE_URL is set)
npm run build:dev   # development build
npm run preview     # serve the built app
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # unit and UI tests
```

The UI tests in `src/components/news-board.ui.test.ts` drive a headless
browser. Install it once with `npx playwright install chromium-headless-shell`.

## Making it yours

1. Change the name and texts: search for `Your Group`, `Your Organization`,
   `Your Venue` and `example.com`.
2. Replace the placeholder SVG images in `public/photos/`, `public/og.svg`,
   `public/__grok/icon.svg` and `public/favicon.svg`. Many link previews
   (social networks, chat apps) do not render SVG share cards, so for a real
   deployment add a 1200×630 `public/og.jpg`; it takes priority over `og.svg`.
   The same goes for the home-screen icon on iOS, which expects a PNG.
3. Edit or remove the sample content in `migrations/0002_group.sql` before
   your first production deploy, or change it in the leader area afterwards.
