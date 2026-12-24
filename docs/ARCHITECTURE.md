# Architecture

## Shape: a modular monolith

One deployable backend, organised into modules with clear boundaries, instead of many microservices.
For a team of 4 to 5 this is faster to build, far easier to debug, and scales to hundreds of thousands
of users. Modules talk through their public service interfaces (never each other's tables), so any one
can later be split into its own service without a rewrite. See `adr/0002-modular-monolith.md`.

```
 Mobile app (Expo)         Admin panel (Next.js)
        \                        /
         \    HTTPS (REST /v1)  /
          v                    v
      Load balancer (TLS, health checks)
                  |
      API instances (NestJS, stateless, 2+)
        | modules: auth, users, circles, plans, events, tickets,
        |          payments, feed, chat, notifications, meet, trust, admin
        |
   +----+-----------+----------------+------------------+
   v                v                v                  v
PostgreSQL        Redis          Job queue (later)  Object storage
(system of     (cache, rate     (push, email,      (photos, voice notes)
 record)        limits, sockets, payouts, images)   behind a CDN
                chat fan-out)
```

## Repository layout

| Path                  | What                                                   |
| --------------------- | ------------------------------------------------------ |
| `apps/api`            | NestJS backend, Prisma schema and migrations           |
| `apps/mobile`         | Expo (React Native) app for iOS and Android            |
| `apps/admin`          | Next.js admin panel                                    |
| `packages/api-client` | Typed client generated from the API's OpenAPI contract |
| `infra`               | Local docker-compose, cloud notes                      |
| `docs`                | This documentation                                     |

## Stack

| Concern        | Choice                                                      | Why                                                         |
| -------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| Language       | TypeScript everywhere                                       | One language, shared types, easy to move between apps       |
| Backend        | NestJS 12 (ESM), Express adapter                            | Modules, DI, validation and OpenAPI are built in            |
| Database       | PostgreSQL 17 via Prisma 7                                  | Relational data (tickets, money, memberships); typed access |
| Cache / queues | Redis (ioredis); BullMQ later, jobs run in the API today    | Rate limits, sockets, short caches                          |
| Mobile         | Expo SDK 58, Expo Router, React Query, i18next              | One codebase for both stores; typed routes; EN/AR with RTL  |
| Admin          | Next.js 16, Tailwind 4                                      | Server components, standalone Docker output                 |
| Contract       | OpenAPI exported from code, client generated                | Mobile and admin break at build time, not in users' hands   |
| Tests          | Vitest, Supertest, PGlite (real Postgres engine, no Docker) | Fast; migrations are tested on every run                    |
| CI             | GitHub Actions + Turborepo                                  | Lint, types, tests, builds, contract-drift check, Docker    |

## How a request flows

1. Client calls `https://api.../v1/...` with `Authorization: Bearer <token>` and `Accept-Language`.
2. Middleware: request id (reused from `X-Request-Id` or generated), structured access log, security
   headers, compression, CORS (admin origin only).
3. Rate limit guard (Redis counters shared by all instances).
4. Controller validates input (Zod / DTO), calls a service. Services use Prisma inside transactions.
5. Any error leaves through one filter and always has the shape
   `{ "error": { "code", "message", "details?", "requestId" } }`. `code` is stable and machine-readable.

## Conventions

- **Versioning**: URL prefix `/v1`. A breaking change ships as `/v2` while old apps keep working. The
  server also publishes a minimum supported app version for a forced update (`/v1/meta/app-config`).
- **Pagination**: cursor-based everywhere (no `OFFSET`). Details in `SCALABILITY.md`.
- **Idempotency**: repeating a write that spends money or a seat changes nothing: unique rows in the database decide,
  not a header.
- **Time**: UTC in the database and API (ISO 8601). Apps format for the user's locale.
- **Money**: integer minor units plus currency code.
- **Files**: clients upload straight to object storage with short-lived signed URLs; the API only stores keys.
- **Localisation**: all user-facing strings live in translation files (`en`, `ar`); the layout mirrors for RTL.

## Decisions on record

See `docs/adr/`. Open ones: payment method (0005), chat build vs buy (0006), voice provider (0007).
