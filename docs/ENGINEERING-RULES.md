# Engineering rules

These rules apply to every change. The most important one is the **Review Gate**: after each feature is
implemented, and before the next one starts, it is reviewed on four points and fixed. A feature is not
"done" until the gate passes.

## The Review Gate

| #   | Question                        | What to check                                                                                                                                                                                                                                                           |
| --- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Scalability**                 | Every query is bounded (limit, cursor) and uses an index. No N+1 (loops that query). Multi-step writes sit in one transaction. Money and seat writes are idempotent. No unbounded in-memory lists. Hot rows and counters are safe under concurrency. Rate limit chosen. |
| 2   | **Optimization**                | Select only the columns a response needs. Payloads are small. Expensive work goes to a queue. Mobile lists are virtualised, images sized, re-renders avoided, requests deduped and cached.                                                                              |
| 3   | **Best practice**               | Input validated by schema. Authorisation checked on the server (ownership and role). Errors use stable codes. No secrets or personal data in logs. Tests cover the happy path, the failures and the abuse cases. Works in English and Arabic (RTL), light and dark.     |
| 4   | **Folder structure and naming** | Code is in the right feature module. A module uses another only through its exported service, never its tables. Files are small and single-purpose. Names say what things are. No dead code, no duplicated helpers.                                                     |

Each feature ends with a short written review (what was checked, what was changed because of it, what is
left as a known limit). Findings that are deferred go in `docs/REVIEW-LOG.md`.

## Backend layout

```
apps/api/src/
  main.ts  bootstrap.ts  app.module.ts
  config/                 env schema, typed config
  common/                 decorators, guards, filters, pipes, pagination, logging, throttle, utils
  infrastructure/         prisma, redis, storage, mail: adapters to the outside world
  modules/<feature>/      one folder per feature
      <feature>.module.ts
      <feature>.controller.ts     HTTP only: parse, call service, shape the response
      <feature>.service.ts        business rules and transactions
      <feature>.schemas.ts        Zod schemas for requests (the API contract)
      <feature>.mapper.ts         database row -> response shape (never return raw rows)
      <feature>.service.spec.ts   unit tests next to the code
  generated/prisma/       generated, never edited
apps/api/test/            end-to-end tests (real HTTP, real database engine)
```

Rules: controllers contain no business logic; services never touch `req`/`res`; every response is built by a
mapper so database fields never leak; shared code is promoted to `common/` only when a second module needs it.

## Mobile layout

```
apps/mobile/src/
  app/                    routes only (thin screens that compose features)
  features/<feature>/     screens' logic: hooks, components, api calls, types for one feature
  components/             shared UI (ui/ primitives, tab bar, header)
  theme/  i18n/  lib/     tokens, translations, api client, helpers
```

## Done checklist (every change)

- [ ] Review Gate written and findings fixed
- [ ] Tests added: unit for logic, end-to-end for endpoints and flows
- [ ] `pnpm verify` passes; `pnpm gen:api` run when the API changed
- [ ] Docs updated (roadmap tick, API contract, ADR if a decision was made)
- [ ] No secrets, no real personal data, no unrequested dependencies

## Working agreements

- Google sign-in is **paused**: the button exists in the UI and is disabled until a staging environment
  and Google credentials exist. Nothing else may depend on it.
- Nothing is deployed until the owner says so.
- Nothing is committed or pushed unless the owner asks.
