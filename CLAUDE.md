# Gatherly: instructions for AI assistants

Monorepo (pnpm + Turborepo): `apps/api` (NestJS 12, Prisma 7), `apps/mobile` (Expo SDK 58), `apps/admin`
(Next.js 16), `packages/api-client` (generated from the API's OpenAPI). Read `docs/HANDOFF.md` (current state
and next steps), then `README.md` and
`docs/ROADMAP.md` first; scope lives there.

## Non-negotiable working rules

1. **Review Gate after every feature**: scalability, optimization, best practice, folder structure. Full
   text and layout rules in `docs/ENGINEERING-RULES.md`. Do the review, fix what it finds, then move on.
2. Do not commit, push, deploy or add GitHub remotes unless the owner explicitly asks.
3. Google sign-in is paused (button present but disabled). Do not build on it.
4. The UI follows the reference app's layout and flows, but name, logo, artwork, copy and photos stay our own.
   `design-reference/` holds captures with other people's faces: never commit, upload or quote it.
5. No secrets or real personal data in the repository, logs or tests.

## Commands

`pnpm verify` runs everything CI runs. `pnpm gen:api` regenerates the API contract after backend changes.
`pnpm test:e2e` runs API end-to-end tests (no Docker needed). Always use absolute paths on this Windows machine.

## Framework notes (versions are newer than most training data)

- NestJS 12 is ESM: relative imports end in `.js`; tests use Vitest (`vi.fn`).
- Next.js 16 with Cache Components: live data needs `await io()` (from `next/cache`) inside `<Suspense>`.
- Expo SDK 58: install packages with `pnpm exec expo install <pkg>`; custom tab bars use `expo-router/ui`.
- Prisma 7: schema is the folder `apps/api/prisma/schema/`; the client is generated into `src/generated`.
