# Scalability and performance

Goal: **100,000 users must not break the product, also when they arrive suddenly.** The load budget below is an
estimate. What has been measured, and on what, is in section 6; the run that counts, a crowd against staging, needs a
cloud and is still to be done.

## 1. Load budget

| Quantity                             | Estimate for 100,000 people a day           |
| ------------------------------------ | ------------------------------------------- |
| API requests per active user per day | ~50                                         |
| Average request rate                 | ~58 requests/second                         |
| Peak (10x average)                   | ~580 requests/second                        |
| Users online at once (10%)           | ~10,000 WebSocket connections               |
| Processor time of a request          | 4 to 10 ms in the API, less in the database |
| Worst realistic spike                | 500 people hit "Request ticket" in 2 s      |

At the peak that is 3 to 6 processor cores for the API and 1 to 2 for the database. Section 4 says what to run.

Steady load is a matter of adding instances. The danger is **spikes and hot rows**, which is where the design effort goes.

## 2. Patterns that make it hold

| Risk                                  | Design answer                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two people buy the last seat          | One atomic `UPDATE ticket_types SET soldCount = soldCount + 1 WHERE id=? AND soldCount < quantity`; a database `CHECK` is the backstop. Tested in `migrations.e2e-spec.ts`.                                                                                                                                                        |
| Double tap or retry charges twice     | One registration per person and event, one live receipt per seat and one live refund per payment, all unique in the database; the second call answers with the first result.                                                                                                                                                       |
| Slow lists as data grows              | Cursor pagination only (`WHERE (createdAt, id) < (?, ?) ORDER BY ... LIMIT n`); indexes match every sort.                                                                                                                                                                                                                          |
| Counting rows is slow                 | Denormalised counters (`memberCount`, `likeCount`...) updated in the same transaction as their rows, so nothing has to reconcile them.                                                                                                                                                                                             |
| Chat history grows without bound      | UUID v7 ids = time order; keyset loading `id < ?`; what is deleted is erased after 30 days; monthly partitions when the table is huge.                                                                                                                                                                                             |
| Notification storms (2,000 pushes)    | Sent after the answer, 500 people at a time, in batches of 100, one retry per batch; a lost batch never stops the next. In-process today: a crash in the middle loses the rest. A queue (BullMQ) comes when volume or reliability asks for it.                                                                                     |
| More people than connections          | A request waits 5 s for a connection (`DATABASE_WAIT_MS`), then hears `503 busy` with `Retry-After`, never a 500. Someone who comes after the last free seat has gone is told so without a transaction.                                                                                                                            |
| More comes in than a server can do    | The last line of defence (`common/http/shed-load.ts`): beyond `MAX_OPEN_REQUESTS` (500), or when the processor is a second behind, a server answers `503 busy` with `Retry-After` at once, before any work. Health checks always get through. The app tries again up to four times, so people see a slow page instead of an error. |
| A popular page falls out of the cache | `CacheService.remember` lets one request fetch it while the others wait for that answer, and lifetimes differ by 10%, so that not everything expires together.                                                                                                                                                                     |
| A long list costs more than its page  | **Two steps:** first only the ids of the page, then the rows by id (`inOrder`). Otherwise the database collects names, pictures and circles for every row that matches before it throws most of them away.                                                                                                                         |
| One query per relation                | Relations come with their row in one statement (Prisma `relationJoins`). The recommended feed went from 23 statements to 8.                                                                                                                                                                                                        |
| Planning costs more than running      | Statements that come all the time are prepared once per connection (`statement-names.ts`). Pages of a list are not: one plan for every city was up to 30 times slower for a big one.                                                                                                                                               |
| Everybody writes "I am here"          | Who is active lives in Redis (`presence.service.ts`); the database hears it at most every 15 minutes per person.                                                                                                                                                                                                                   |
| Thousands of picture links a second   | Links are signed by our own few lines (`link-signer.ts`): the SDK took 0.8 ms for each, more than the rest of a page.                                                                                                                                                                                                              |
| Every phone asks every minute         | The live connection says that there is something new (`notice`); the app asks by itself only every five minutes.                                                                                                                                                                                                                   |
| We make the rush ourselves            | Campaigns and recaps reach 10,000 people a minute, all campaigns and servers together; small groups are put together over some minutes; emails go 5,000 an hour per server.                                                                                                                                                        |
| Everybody reconnects at once          | After a restart, phones wait a random moment before they open their live connection again. They close it after 30 s in the background, so a server holds only people who are looking.                                                                                                                                              |
| One slow dependency stalls the API    | Timeouts on every outbound call, 15 s for a database statement, bounded connection pools, readiness probe separate from liveness.                                                                                                                                                                                                  |
| Redis outage                          | Rate limiting fails **open** (logged); cache misses fall back to the database; chat degrades, API stays up.                                                                                                                                                                                                                        |
| Server instances differ               | Servers are stateless: no sessions or uploads in memory. Any instance can serve any request.                                                                                                                                                                                                                                       |
| Photos slow every request             | Direct-to-storage uploads with signed URLs, shrunk on the phone to 1920 px (1440 px when cropped). The server makes a 384 px WebP of every profile photo (`small-picture.ts`), and lists get that one. Covers and post pictures have no small copy yet: resize at the CDN when photo traffic grows.                                |
| Hot reads                             | Reference lists are cached by Redis and by phones; top-rated hosts for ten minutes per city; account status for a minute. The feed and the event list read the database through an index per sort.                                                                                                                                 |
| Abuse and scraping                    | Rate limits per signed-in person (per address when signed out, because many phones share one), stricter on login, codes, reports and messages.                                                                                                                                                                                     |
| Bad deploy                            | Health-gated rolling deploys, backward-compatible migrations (expand, then contract), one-click rollback.                                                                                                                                                                                                                          |

## 3. Database rules

- Every `WHERE`/`ORDER BY` used by a list endpoint has an index. Foreign keys that nothing looks up by (who reviewed,
  which skill) have none on purpose, unless rows they point at are deleted: Postgres then looks for them, and without
  an index reads the whole table each time. `migrations.e2e-spec.ts` fails when such an index is missing. Partial indexes
  keep the hottest ones small (unread notifications, upcoming events, pending approvals).
- **A list is read in two steps** (ids, then rows), and its cursor also gives the index a plain bound
  (`createdAt <= …`), so that page 50 starts where it should instead of reading the 49 before it.
- Connection pool is bounded per instance (`DATABASE_POOL_MAX`). Total connections = pool x instances; keep
  it below the database limit. With more than about ten instances put a pooler in front:
  - **PgBouncer** in transaction mode needs `max_prepared_statements` (1.21 or later) and
    `ignore_startup_parameters = statement_timeout,idle_in_transaction_session_timeout`; set those two on the database
    role instead. Older ones: `DATABASE_NAMED_STATEMENTS=false`.
  - **RDS Proxy** may keep a connection for one client once a statement has a name, which defeats its purpose. Start with
    `DATABASE_NAMED_STATEMENTS=false`.
- Hot tables are cleaned up after 2 to 5% of their rows changed instead of 20% (migration 0033), and pages of
  conversations keep some room, so that "last message" can be written without touching an index.
- One database is enough for 100,000 people a day. Read replicas arrive when read load needs them. Code goes through one Prisma client, so adding a
  read-only client for list endpoints is a small change.
- Migrations are **expand, then contract**: add the new column, deploy code that writes both, backfill,
  switch reads, drop the old column later. No migration may lock a hot table for long.
- Money only changes through the append-only ledger (trigger-enforced). Balances are sums of entries.
- Rows nobody can use any more are deleted hourly in batches (`modules/maintenance`): expired sessions, email codes
  after 2 days, notifications after 90 days, and what people deleted themselves after 30 days, with its files.
- `random_page_cost` is 1.1 (migration 0027; on a managed database set it in the parameter group): these are SSDs, and
  with the default the planner reads whole tables instead of using an index.
- Search starts on Postgres trigram indexes; a dedicated search engine is added only when needed.

## 4. Compute

- Containers behind a load balancer, minimum 2 instances across zones, autoscaling on CPU (60%) and request latency.

| People a day | API (1 vCPU, 1.5 GB each) | PostgreSQL    | Redis          |
| ------------ | ------------------------- | ------------- | -------------- |
| 1,000        | 2                         | 2 vCPU, 4 GB  | the smallest   |
| 10,000       | 2 to 3                    | 2 vCPU, 8 GB  | the smallest   |
| 100,000      | 6 to 8, up to 12          | 4 vCPU, 16 GB | 1.5 GB or more |

Worked out from section 6, not tried in a cloud: the staging run decides. Node uses one core per instance, so more
instances help and bigger ones do not. For pictures and videos put a CDN before the bucket.

- Graceful shutdown (`enableShutdownHooks`): in-flight requests finish before an instance stops.
- Timed work (event digest, housekeeping) runs inside the API today and stays small with 100,000 people (section 6); a Redis claim lets one server do it. A separate
  worker process comes with the job queue.
- Idle connections are kept 65 seconds, longer than a load balancer keeps them, so it never sends to a closed one.
- WebSockets: sticky not required; Redis pub/sub fans messages to whichever instance holds the socket.

## 5. Mobile performance

- Lists, the posts of a circle included, are virtualised and paginated; images are sized for the screen and cached. Lists of
  large pictures keep nine screens alive instead of 21 (`PICTURE_WINDOW`).
- The person signed in is stored with the session, so the app opens at once and asks `/v1/me` beside everything else. A cold
  start is eight requests, all at the same time, nearly all answered with "not changed" (304).
- **Coming back to the app refreshes only the page in front** (`lib/query.ts`, `lib/when-seen.ts`); the others follow when they are
  shown. With every tab opened before, coming back to Chat went from more than 11 requests to 5. Import `useQuery` and
  `useInfiniteQuery` from `@/lib/query`: a lint rule refuses the library's own.
- A long list does not read all its pages again on coming back, and one that is on no screen keeps only its first page
  (`lib/paging.ts`). Pulling down to refresh still reads every loaded page.
- The chat list is read again for a new message only while it is on the screen. Otherwise it is marked as old.
- React Query caches responses and dedupes requests; retries only network and 5xx errors. When the server
  says when to come back, the app waits that long.
- The Hermes bytecode bundle is built per release; startup does one tiny request (`/v1/meta/app-config`).
- What the app itself weighs: 6.8 MB of code and 2.9 MB of pictures and fonts. Icon sets are imported one by one
  (`@expo/vector-icons/Ionicons`), which took 3.3 MB of unused fonts away; a lint rule refuses the general import. The second set
  (1.3 MB) is there for the verified tick and the chess pieces only.
- Offline: screens show cached data and a clear "cannot reach the server" state; the app never locks out
  on a failed version check.

## 6. How we prove it

| Test           | Tool                                            | Pass condition                                                                              | State                                                                 |
| -------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Load           | `src/dev/load/run.ts` against staging           | 100,000 people in the database, 580 requests a second, p95 < 500 ms, error rate < 0.5%      | Waits for staging                                                     |
| Ticket spike   | `test/spike.e2e-spec.ts`, `pnpm load:local`     | 500 requests at once on one event: exactly the seats there are, everybody else hears "full" | Passes; the time it takes waits for staging                           |
| Chat           | `test/live-load.e2e-spec.ts`, `pnpm load:local` | 2,000 connections, message delivery p95 < 1 s                                               | 1,000 connections on one server pass; the rest waits for staging      |
| A year of data | `pnpm load:profile`                             | No page reads a whole table that grows                                                      | Passes (100,000 people)                                               |
| Soak           | `src/dev/load/run.ts` against staging           | 4 hours steady load, no memory growth, no connection leaks                                  | Waits for staging                                                     |
| Failure drills | manual, `RUNBOOK.md`                            | Kill Redis, kill a database replica, kill an instance: product stays usable                 | Rate limits without Redis are unit tested; the rest waits for staging |

### Measured on a laptop (2026-12-23 and 24)

Everything on one computer with 8 threads: visitors, API and database. The database is PGlite: WebAssembly, **one
connection, one statement at a time**, several times slower than a real Postgres. It holds 100,000 people and a year
of what they did.

**What a page costs** (`pnpm load:profile --people 100000`, time in the database):

| Page                     | Before        | After                              |
| ------------------------ | ------------- | ---------------------------------- |
| Comments of a post       | 111 ms        | 0.9 ms                             |
| Recommended posts (Home) | 29 ms         | 3.9 ms, 8 statements instead of 23 |
| Events that are over     | 61 ms         | 2.3 ms                             |
| Everybody's posts        | 39 statements | 10                                 |
| An event                 | 23 statements | 6                                  |
| The Meet deck            | 22 statements | 8                                  |

The slowest now: the admin's search for people (18 ms), searching a chat with everybody in it (13), the chats of a very
busy member (11), a circle's members by name (10). Everything a member opens every day stays under 11 ms.

**An ordinary rush** (`pnpm load:local`, 150 visitors, 100 people wanting a seat, 100 live connections, a minute): none
failed, and a request costs 10 ms of processor time in the API and 11 in the (slow) database, down from 14 and 18.

**Far too many** (1,000 visitors on that one connection, within 15 seconds, and 500 people wanting 100 seats): the server
stays up and its memory flat. Exactly 100 seats were given, every one of some 700 messages was heard, no live connection
dropped. In the first rush 10 to 13% of the requests gave up after five tries; failures went to zero as the crowd thinned.
The limit there is the single connection of the test database, not the API.

**Timed work with 100,000 people:** the recaps of eight cities 6 seconds; a campaign to 57,000 people 10 seconds of work,
spread over six minutes; 5,000 emails 17 seconds without the mail server; 9,160 small groups two minutes when all
100,000 had asked for one (now with a pause after each round); memory stayed under 400 MB.

What this does not say is how fast answers are in production. That is what the staging run is for:
`node dist/dev/load/run.js` with the crowd made by `seed.ts`; its limits (p95 under 500 ms, under 0.5% failed,
messages under a second) are checked by the tool itself.

`/metrics` and `infra/monitoring/alerts.yml` cover request rate, p95 latency, error rate, requests waiting for a database
connection, requests turned away, live connections, memory, event loop and timed jobs. Database CPU, connections and Redis memory come from
the cloud's own monitoring; payment failures and queue depth follow with real payments and a queue.

## 7. Already true in the repository today

- Stateless API with bounded Postgres pool, lazy Redis, graceful shutdown.
- Rate limiting per person, with an optional Redis store shared across instances (unit tested, fails open).
- 500 seat requests at once for 100 seats: exactly 100 seats. 1,000 live chat connections on one server.
- Hosts to pay are found with one query, however many there are.
- Liveness and readiness probes separated; readiness reports which dependency failed.
- Cursor-friendly schema: time-ordered ids, composite indexes for every planned list.
- Seat guard, ledger and counters verified by tests on a real Postgres engine.
- Request ids on every request and error, structured JSON logs with secrets redacted.
