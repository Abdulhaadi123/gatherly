# Database design

PostgreSQL 17, accessed through Prisma 7. The schema is the multi-file folder
`apps/api/prisma/schema/` (one file per domain). It covers **every phase** so later work never forces a
redesign; tables are only used by the API once their phase starts.

- 69 tables across all phases (68 in `0001_init` plus `email_codes`). The schema is the source of truth; tests apply every migration.
- `0001_init` is generated from the schema. `0002_integrity_and_search` adds rules Prisma cannot express
  (check constraints, triggers, partial and trigram indexes). `0003_phase1_auth_and_social` adds email codes, an account status reason,
  one connection row per pair and one open report per reporter and target. `0004_onboarding_complete` adds `users.onboardingCompletedAt`
  (the profile was sent for review; approval needs it) and `users.termsAcceptedAt` (when the sign-up agreement was ticked). Both run in `test/migrations.e2e-spec.ts`
  against a real Postgres engine.
- `0005_circles` adds `communities.reviewNote`, the discover and roster indexes and one live circle name per city.
  `0006_feed` adds a partial index for each way the home feed is read (latest, global, top). `0007_plans` adds the
  city and circle plan indexes.
- Rule: **never edit an applied migration**; add a new one.

## Conventions

| Topic        | Rule                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------- |
| Names        | Tables are snake_case plural (`@@map`). Columns keep Prisma camelCase.                             |
| Ids          | UUID v7: time-ordered, so inserts stay index-friendly and `ORDER BY id` is chronological.          |
| Time         | `timestamptz(3)`, always UTC.                                                                      |
| Money        | Integer minor units (paisa) + ISO currency. Never floats.                                          |
| Counters     | Denormalised (`memberCount`, `likeCount`...). Changed in the same transaction; reconciled nightly. |
| Deletes      | Soft delete (`deletedAt`) only where users can see or restore data. Account deletion anonymises.   |
| Polymorphism | Only where one queue must hold many kinds (reports, saved items, polls on posts or messages).      |
| Enums        | Database enums for closed sets. Open sets (plan activity keys) are strings validated by the API.   |

## Map by area

| File                  | Tables                                                                                                                                                                                                                                                           | Phase |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `identity.prisma`     | cities, users, auth_identities, sessions, devices, user_photos, skills, user_skills, prompt_questions, user_prompts, interests, user_interests, user_settings, profile_change_requests, friend_invites, connections, blocks, reports, saved_items, notifications | 1     |
| `community.prisma`    | communities, community_members, community_invites, community_photos, posts, post_images, post_likes, comments, comment_likes, polls, poll_options, poll_votes                                                                                                    | 2     |
| `plans.prisma`        | plans, plan_tagged_friends, plan_participants, plan_skips                                                                                                                                                                                                        | 2     |
| `events.prisma`       | events, event_co_hosts, ticket_types, registrations, event_photos, event_reviews                                                                                                                                                                                 | 3     |
| `payments.prisma`     | payments, ledger_entries, host_payout_accounts, payouts, refund_requests                                                                                                                                                                                         | 3     |
| `chat.prisma`         | conversations, conversation_members, messages, message_reactions                                                                                                                                                                                                 | 4     |
| `meet.prisma`         | meet_swipes, matches, profile_views, meet_boosts, subscriptions                                                                                                                                                                                                  | 5     |
| `trust-market.prisma` | face_verifications, trust_events, thrift_listings                                                                                                                                                                                                                | 6, 8  |
| `games.prisma`        | voice_rooms, game_sessions, game_players, game_stats                                                                                                                                                                                                             | 7     |
| `growth-admin.prisma` | weekly_recaps, promos, campaigns, sponsors, app_settings, admin_users, admin_audit_logs                                                                                                                                                                          | 1, 8  |

## Core relationships

```mermaid
erDiagram
  CITY ||--o{ USER : "lives in"
  USER ||--o{ COMMUNITY_MEMBER : joins
  COMMUNITY ||--o{ COMMUNITY_MEMBER : has
  COMMUNITY ||--o{ EVENT : hosts
  USER ||--o{ EVENT : "hosts"
  EVENT ||--o{ TICKET_TYPE : sells
  EVENT ||--o{ REGISTRATION : receives
  USER ||--o{ REGISTRATION : makes
  TICKET_TYPE ||--o{ REGISTRATION : "chosen in"
  REGISTRATION ||--o{ PAYMENT : "paid by"
  PAYMENT ||--o{ LEDGER_ENTRY : "records"
  USER ||--o| HOST_PAYOUT_ACCOUNT : "paid to"
  CONVERSATION ||--o{ MESSAGE : contains
  CONVERSATION ||--o{ CONVERSATION_MEMBER : has
  USER ||--o{ MEET_SWIPE : swipes
  MEET_SWIPE }o--|| MATCH : "mutual likes become"
  MATCH ||--|| CONVERSATION : opens
```

## Rules enforced by the database (and tested)

- Emails are stored lower-cased and are unique; one main photo per user; photo slots 0 to 5; prompt slots 0 to 2.
- No self-connections, self-blocks or self-swipes; a match is stored once with the smaller id first.
- Event ends after it starts; **who can attend (`audience`) can never change** after creation.
- Tickets cannot be oversold (`soldCount <= quantity`); ratings are 1 to 5; counters never go negative.
- Payments, payouts, ledger entries and thrift prices are positive; **the ledger is append-only**
  (update, delete and truncate are rejected by triggers).
- A poll belongs to exactly one post or one message; group chats hold 2 to 50 members.
- Search: trigram indexes on event titles, plan titles, circle names and people's names.

## Migrations workflow

```powershell
pnpm infra:up                 # local Postgres and Redis (needs Docker)
pnpm db:migrate               # create and apply a migration from schema changes (dev)
pnpm --filter @gatherly/api db:deploy   # apply pending migrations (staging, production)
```

Without Docker, `pnpm test:e2e` still verifies all migrations on PGlite. Phase 3 added migration `0010_payment_due`; Phase 4 added
`0011_chat_rooms` (one chat per circle, event and plan; `(conversationId, createdAt)` for unread counts).
