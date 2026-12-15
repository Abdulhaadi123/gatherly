# ADR 0003: Stack: NestJS, PostgreSQL + Prisma, Redis, Expo, Next.js

Status: accepted

## Context

TypeScript is already used across the team's work. The product is relational (people, circles, events,
tickets, money) and needs real-time chat.

## Decision

- **Backend:** NestJS 12 on the Express adapter. Chosen for modules, dependency injection and built-in
  OpenAPI. Express stays because Helmet, compression and pino-http are Express middleware. The newer
  Node adapter Nest advertises can be benchmarked later (it is a one-line swap).
- **Database:** PostgreSQL 17 with Prisma 7 (typed queries, readable schema, migrations). Raw SQL is used
  where it matters (seat guard, ledger rules, trigram search).
- **Redis:** rate limits, cache, socket fan-out and queues.
- **Mobile:** Expo SDK 58 with Expo Router (typed routes), React Query, i18next.
- **Admin:** Next.js 16 with Tailwind 4.
- **Validation:** Zod everywhere (config, request bodies when endpoints arrive).
- **Observability:** pino JSON logs with request ids from day one; Sentry and OpenTelemetry are added
  with Phase 1 staging. The scaffold's NestJS Observe telemetry was removed on purpose to avoid an
  unrequested third-party data flow.
- **Versions:** TypeScript is pinned per app to what each toolchain supports (5.9 for the repo root, admin
  and api-client; 6.0 for the API and mobile, as their templates require). ESLint 9 is used in mobile because
  the Expo lint plugins do not support ESLint 10 yet.

## Consequences

One language across the stack. Prisma limits some exotic SQL features, which are covered by hand-written
migrations. Major-version upgrades (Prisma 8 is in release-candidate) are scheduled deliberately, not automatically.
