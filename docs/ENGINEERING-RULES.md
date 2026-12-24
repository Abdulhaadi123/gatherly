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

### Reading the database

1. **A list is read in two steps.** First `select: { id: true }` with the filter, the order and the limit; then the rows by
   id, put back in order with `inOrder` (`common/prisma/in-order.ts`). Relations are joined in the same statement
   (`relationJoins`), and in one step they would be joined for every row that matches, not only for the page.
2. A cursor also carries a plain bound on the first sort column (`createdAt: { lte }`), so that the index starts there.
3. Text from a person goes into a search through `contains()` (`common/prisma/search.ts`), which takes `%` and `_` as they
   are.
4. Statements that come all the time are prepared by themselves; pages of a list are left out on purpose
   (`infrastructure/prisma/statement-names.ts`).
5. After adding a list: `pnpm load:profile --people 100000`. More than 10 ms in the database, or a statement per row,
   is a finding.
6. Something many people look at goes through `cache.remember`; something every member does every minute does not go to
   the database (`presence.service.ts` shows how).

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
