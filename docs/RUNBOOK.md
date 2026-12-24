# Runbook

What to do when something breaks, and the few jobs that are done by hand. Written for whoever is awake:
each part says how to see the problem, what to do first, and how to know it is over.

Not verified yet: nothing is deployed, so the steps that need the cloud have not been walked through.
Do that on staging before launch and correct this page.

## Before anything else

1. **Is it us?** `https://API/health/live` says whether an instance runs, `/health/ready` whether it reaches the
   database and Redis.
2. **What changed?** Most incidents follow a deploy. If one went out in the last hour, roll back first and
   look for the reason afterwards.
3. **Tell people.** After ten minutes of trouble, put a line on the status page (below) and update it every half hour.
4. Write down times as you go. They become the report.

| Severity | Meaning                                                 | Answer within        |
| -------- | ------------------------------------------------------- | -------------------- |
| 1        | Members cannot use the app, or data or money is at risk | 15 minutes, any hour |
| 2        | A feature is broken for many people                     | 2 hours, in the day  |
| 3        | Something is wrong that few notice                      | the next working day |

## The numbers

`GET /metrics` with `Authorization: Bearer METRICS_TOKEN` (Prometheus format; without the token it is a 404).
Alert rules are in `infra/monitoring/alerts.yml`.

| Number                                 | Healthy              | Otherwise                                         |
| -------------------------------------- | -------------------- | ------------------------------------------------- |
| `http_request_duration_seconds`, p95   | under 0.5            | [Slow](#slow)                                     |
| the same with `status="5.."`           | under 2% of requests | [Many errors](#many-errors)                       |
| `db_pool_waiting`                      | 0                    | [The database](#the-database-is-the-bottleneck)   |
| `http_requests_shed_total`             | does not grow        | [Too many people](#too-many-people-at-once)       |
| `process_event_loop_delay_p99_seconds` | under 0.1            | [Slow](#slow)                                     |
| `process_resident_memory_bytes`        | flat over a day      | a leak: restart, then find it                     |
| `live_connections`                     | follows the day      | a sudden zero: [Chat is silent](#chat-is-silent)  |
| `job_runs_total{result="failed"}`      | does not grow        | [A background job fails](#a-background-job-fails) |

A request that fails shows the member a request id. Search the logs for it: it is on every line of that request.

## The API does not answer

1. Look at the instances: are they starting and dying? The last log line before the exit says why. "Invalid
   environment" lists the settings that are missing or unsafe; the API refuses to start with them.
2. `/health/live` answers but `/health/ready` does not: it is the database or Redis, not the API.
3. Began with a deploy: roll back to the previous image. Migrations only ever add (see `docs/DATABASE.md`), so
   the previous version works with the new schema.

## Many errors

1. Which route? Group `http_request_duration_seconds_count` by `route` and `status`.
2. One route: look at its last change. All routes: look at the database.
3. An outside service (Giphy, LiveKit, mail, push) never makes other features fail. If it does, that is the bug.

## Slow

1. One route or all? One: run `pnpm load:profile` on a developer machine. It opens every page on a year of
   data and prints the statements that take long, and those repeated per row.
2. All, and `event_loop_delay` is high: the instances are out of CPU. Add instances.
3. All, and `db_pool_waiting` is above zero: the next section.

## Too many people at once

The log says `Too busy: some were told to come back`, `http_requests_shed_total` grows, and members see "Many people are
here right now". A server turns people away when `MAX_OPEN_REQUESTS` are open at once (`reason="full"`) or when its processor is
more than a second behind (`reason="slow"`). It is not broken: those inside get their answer, and the app comes back by
itself.

1. Add instances. That is the answer in nearly every case; do not restart the ones that run.
2. `db_pool_waiting` is above zero as well: requests are open because they wait for the database. Go to the next section;
   more instances would make it worse.
3. One address or one person sends most of it: block it at the load balancer.
4. We caused it ourselves (a campaign): cancel it in the admin panel. It goes out in parts of 10,000 people a minute
   (`BATCHES_PER_MINUTE` in `broadcasts.service.ts`).

Do not raise `MAX_OPEN_REQUESTS` in a rush: more people inside means that everybody waits longer.

## The database is the bottleneck

Members see "Many people are here right now"; the API answers `503 busy` and logs `Database busy`. Nothing was changed by
a request that got this answer.

1. What runs right now: `SELECT pid, now() - query_start AS age, state, left(query, 120) FROM pg_stat_activity
WHERE state <> 'idle' ORDER BY age DESC;`
2. One statement that never ends: `SELECT pg_cancel_backend(PID);`. The API's own statements stop by themselves after
   `DATABASE_STATEMENT_TIMEOUT_MS` (15 seconds).
3. Many different ones: the machine is too small. Make the instance larger (a few minutes of failover).
4. Too many connections: `DATABASE_POOL_MAX` × instances must stay below the server's `max_connections`. With more than
   about ten instances put PgBouncer or RDS Proxy in between; what to set is in `docs/SCALABILITY.md`, section 3.
5. "prepared statement ... does not exist" in the log: the pooler does not know prepared statements. Set
   `DATABASE_NAMED_STATEMENTS=false` and restart.

## Redis is down

Nothing has to be done at once. Rate limits stop counting, pages come from the database, and a live message reaches
only people on the same instance (the app also asks again when it is opened). Signed-out phones stay signed in for up to
15 minutes, until their token ends: after a stolen account, that matters. Restore Redis; nothing in it needs to be recovered.

## Chat is silent

1. `live_connections` is zero everywhere: the load balancer no longer lets WebSockets through (`/ws`).
2. People hear only some messages: `REALTIME_BUS` must be `redis` with more than one instance (the API checks it at the start).

## A background job fails

Jobs run inside the API; Redis lets one instance do each. The log line `Run failed` names the reason. They pick up where
they stopped, so a restart is always safe and nobody is told twice.

| Job                  | Every   | If it stands still                                             |
| -------------------- | ------- | -------------------------------------------------------------- |
| `BroadcastsService`  | minute  | campaigns from the admin panel do not go out                   |
| `CallsService`       | seconds | unanswered calls keep ringing                                  |
| `SmallGroupsService` | hour    | nobody is put into a new group                                 |
| `RecapsService`      | hour    | the Monday recap is late                                       |
| `EventDigestService` | hour    | "events in your city" emails are late                          |
| `LoungeService`      | 10 min  | a new city has no Lounge; people who were missed are not in it |
| `GamesNightService`  | hour    | no new games night on Thursday (`GAMES_NIGHT_ENABLED`)         |
| `SeatQueueService`   | minute  | nobody who asked for the games night is let in                 |
| `MaintenanceService` | hour    | old rows pile up; deleted things are not erased after 30 days  |

## Restore the database

Two copies exist: the database service's own (any moment of the last 7 days or more) and the daily dump in another region
(`infra/backup/backup.sh`, 35 days). Every pull request proves that a dump comes back whole (`test/backup.e2e-spec.ts`).

**A table or some rows are gone, or a migration went wrong.** Use the service's own copy:

1. Severity 1. Stop writes: scale the API to zero, and say so on the status page.
2. Restore "to a point in time" a minute before the mistake, **into a new instance**. The old one stays untouched.
3. Check it: `psql NEW_URL -f infra/backup/check.sql` prints nothing when all is well.
4. Put the new address into the secrets manager and start the API. Sign in, open a chat, look at a payment.
5. Keep the old instance for two weeks: what was written between the copy and the stop is only there.

**The whole instance or account is gone.** Create an empty PostgreSQL 17, fetch the newest dump and its `.sha256`, then
`TARGET_URL=... infra/backup/restore.sh FILE`. It refuses a database that is not empty, and checks what it restored.

Drill it every three months on staging and write the time it took here. Goals: at most 5 minutes of data lost, back
within an hour.

| Date | Which copy | Size | Took | By  |
| ---- | ---------- | ---- | ---- | --- |
|      |            |      |      |     |

## Face checks pile up

Our own server compares the pictures (ADR 0008); what it is not sure about waits under "Face checks" in the admin panel. A
few there are normal. If nearly all land there:

1. The log line `Face check ... is left to a person` names the reason. "took too long" or "stopped" means the server is short of
   memory or processor: the models take some 400 MB while in use and are given back after five idle minutes.
2. To switch the comparing off, set `FACE_CHECKS=people` and restart. Everything keeps working, only slower for members.
3. An automatic tick that turns out wrong: "Take the verified tick away" on the person's page in the admin panel. From then
   on a person decides their next check. If it happens more than once, lower `SAME_PERSON` in `modules/trust/face-rules.ts`.

Pictures of checks that were begun and never sent stay in the bucket under `face-checks/`. Give that prefix a lifecycle
rule that deletes after 30 days; a check that still waits for a person after that has to be made again.

## A secret has leaked

| Secret                | What to do                                                                                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_ACCESS_SECRET`   | Replace it, deploy. Every phone gets a new token by itself within a moment.                                                                                                 |
| `JWT_ADMIN_SECRET`    | Replace it, deploy. Admins sign in again. Read the audit log of the last days.                                                                                              |
| `ENCRYPTION_KEY`      | Bank details and admin 2FA are encrypted with it. Decrypt with the old, encrypt with the new, then replace. There is no script yet: write it together with a second person. |
| Database password     | New password on the role, new value in the secrets manager, deploy.                                                                                                         |
| Storage, mail, stores | Revoke at the provider first, then replace.                                                                                                                                 |

Then find out how it leaked. If members' data was reached, the owner decides with a lawyer whom to tell, and when.

## A dangerous member

1. Admin panel → Users → the person → **Ban**. They are signed out within seconds, everywhere.
2. Do not delete anything: reports, messages and pictures are proof. Deleted content is kept for 30 days, longer while a
   report about it is open.
3. A child is in danger, or the police ask: the owner answers, never support. Write down who asked for what, and when.

## Load test

Never against production. On a staging copy with the size of production:

```
DATABASE_URL=... JWT_ACCESS_SECRET=... node dist/dev/load/seed.js --people 100000 --out cast.json
node dist/dev/load/run.js --url https://staging.example.com --cast cast.json --visitors 10000 --rush 500 --sockets 10000 --seconds 300
```

The run prints what every step took and ends with an error when a promise from `docs/SCALABILITY.md` is broken. A soak test
is the same with `--seconds 14400`: memory and connections must be where they were at the start. The staging API needs a high
`THROTTLE_LIMIT` for it. On a laptop, `pnpm load:local` does a small one without installing anything (`--people 100000` for a
full database, `--keep <folder>` to use it again, `--cpu <folder>` to see where the processor time goes).

## The status page

`site/pages/status.html`. Edit it, run `node site/build.mjs --release`, upload `site/dist`. It is a plain file on
other servers than the app, so it works when the app does not. Say what does not work, since when, and when the next
update comes. Never why, until it is certain.

## After an incident

Within three days, one page: what members noticed, the times, the cause, what stops it from happening again. No blame.
