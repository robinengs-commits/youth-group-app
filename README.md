# Youth Group App

A website and app template for a community or youth group. Visitors see the
group's front page, news and calendar. Leaders sign in to a private area where
they manage content, events, sign-ups, resources, roles and a team chat. The
app can be installed on a phone's home screen and can send push notifications.

A fresh install is filled with sample content for a fictional group called
Åkerblink: a Thursday youth meeting at Åkerblink-huset in Nygrend. Swap that
sample for your own group before you go live. The user interface text is in
Norwegian (bokmål).

## Background

This repository is a generic version of a youth-group site built with Grok
Build. A version of it is in real use for a church youth group in Bergen. The
names, the place and the Thursday meeting in this sample are made up, so the
template can be reused without copying that group.

![Forsiden med eksempelinnholdet for Åkerblink](docs/front-page.png)

*Forsiden slik den ser ut med eksempelinnholdet for Åkerblink.*

## Features

- **Public front page** with a hero image, a short introduction, the next
  event and a photo gallery. Leaders edit it from *Ledelse → Forside*.
- **News** (`/nyheter`): announcements with an image, a publish date and a
  visibility level (published or unpublished, plus audience levels).
- **Calendar** (`/kalender`): upcoming events with details and RSVPs.
- **Leader area** (`/ledelse`): manage the front page, news, events,
  resources (links and files), roles and access.
- **Roles and access**: new accounts start as *pending*; admins approve them
  and assign roles (for example helper, guide, leader, admin).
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

1. Change the name and texts. Search for `Åkerblink`, `Åkerblink nærmiljølag`,
   `Åkerblink-huset`, `Tunveien 8, Nygrend`, `akerblink.example.com` and
   `Et sted å høre til`. Do not do a blanket search for `example.com`: that
   also hits `.env.example`, the web-push contact fallback and the auth tests,
   which should stay as they are.
2. Replace the placeholder SVG images in `public/photos/`, `public/og.svg`,
   `public/__grok/icon.svg` and `public/favicon.svg`. Many link previews
   (social networks, chat apps) do not render SVG share cards, so for a real
   deployment add a 1200×630 `public/og.jpg`; it takes priority over `og.svg`.
   The same goes for the home-screen icon on iOS, which expects a PNG.
3. Sample content lives in `migrations/0002_group.sql` and
   `migrations/0012_demo_content.sql`. Edit it before the first production
   deploy, or change it later in the leader area.
