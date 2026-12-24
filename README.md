# Gatherly

In-person meetups app: plans, events with tickets, circles (communities), chat, and a Meet (swipe) tab.
Mobile app for iOS and Android, an admin panel, and the API behind both. One TypeScript monorepo.

> Status: **every phase of the roadmap is built** (0 to 9), passes the automated tests and has been run on an Android emulator. Google sign-in is paused. Waiting for accounts and keys: hosting, sound in voice rooms and calls (LiveKit), GIFs (Giphy), purchases (RevenueCat and the stores), push to a real phone (Expo and Firebase). Nothing is deployed. Current state and next steps: [`docs/HANDOFF.md`](docs/HANDOFF.md). The scope of every phase is in [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Repository

| Path                  | What                                                          |
| --------------------- | ------------------------------------------------------------- |
| `apps/api`            | NestJS backend, Prisma schema and migrations                  |
| `apps/mobile`         | Expo (React Native) app, English + Arabic (RTL), dark mode    |
| `apps/admin`          | Next.js admin panel                                           |
| `packages/api-client` | Typed API client generated from the backend contract          |
| `infra`               | Local services (Docker Compose), backups, alerts, cloud notes |
| `site`                | Public pages: terms, privacy, guidelines, support, status     |
| `docs`                | Roadmap, architecture, scalability, security, database, ADRs  |

## Prerequisites

- Node.js 22 (`.nvmrc`), pnpm 12 (`corepack enable`)
- Docker (only for the local database and Redis; tests do not need it)
- Android Studio emulator or a phone with a development build (for the mobile app)

## Quick start without installing anything

```powershell
pnpm install
pnpm dev:stack          # API on :3000 with an in-process database, fake Redis, emails printed to the console
pnpm dev:admin          # admin panel on :3001  (admin@gatherly.local / dev-admin-Password-1)
```

The dev stack forgets everything when it stops. It prints verification codes in its console, so sign-up works with no mail server, and photos really upload
and come back (kept in memory). Restart it and an app that is still open holds out-of-date saved lists: reload the app (or sign out) after a restart.

## Quick start with real services (Docker)

```powershell
pnpm install
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/admin/.env.example apps/admin/.env
Copy-Item apps/mobile/.env.example apps/mobile/.env

pnpm infra:up          # Postgres, Redis, mail catcher
pnpm db:migrate        # create the tables
pnpm dev:api           # http://localhost:3000  (docs at /docs)
pnpm dev:admin         # http://localhost:3001
pnpm dev:mobile        # Expo dev server
```

## Everyday commands

| Command             | Does                                                                   |
| ------------------- | ---------------------------------------------------------------------- |
| `pnpm verify`       | Everything CI runs: format, lint, types, tests, e2e, build             |
| `pnpm test`         | Unit tests in every package                                            |
| `pnpm test:e2e`     | API end-to-end tests and database migration tests (PGlite, no Docker)  |
| `pnpm gen:api`      | Rebuild the API, re-export the OpenAPI contract, regenerate the client |
| `pnpm db:migrate`   | Create and apply a migration after editing `apps/api/prisma/schema/`   |
| `pnpm load:local`   | A small load test on this computer, nothing to install                 |
| `pnpm load:profile` | What every page costs on a database with a year of data                |
| `pnpm format`       | Format the repository                                                  |

## Working rules

1. **Backend changes the contract?** Run `pnpm gen:api` and commit `packages/api-client`. CI fails if it is stale.
2. **Database changes** are new migrations, never edits to applied ones. Add a test when a migration adds a rule.
3. **Every screen** works in English and Arabic (RTL) and in dark mode; text goes in `src/i18n/locales`, styles use theme tokens.
4. **Every list endpoint** is cursor-paginated and indexed; every money or seat write can be repeated safely
   (see [`docs/SCALABILITY.md`](docs/SCALABILITY.md)).
5. No secrets, real photos or personal data in git. See [`docs/SECURITY.md`](docs/SECURITY.md).
6. Decisions that are expensive to reverse get an ADR in `docs/adr/`.

## Documentation

[Roadmap](docs/ROADMAP.md) · [Architecture](docs/ARCHITECTURE.md) · [Scalability](docs/SCALABILITY.md) ·
[Security](docs/SECURITY.md) · [Database](docs/DATABASE.md) · [API contract](docs/API-CONTRACT.md) ·
[UI reference](docs/UI-REFERENCE.md) · [Runbook](docs/RUNBOOK.md) · [Support](docs/SUPPORT.md) ·
[Going into the stores](docs/STORE-SUBMISSION.md) · [Handoff](docs/HANDOFF.md) · [ADRs](docs/adr)

## Brand and legal

Gatherly reproduces the reference product's features, layout and flows. Its name, logo, artwork, copy,
photos and fonts are our own or properly licensed. The working name "Gatherly" is not final; check
trademarks before launch.
