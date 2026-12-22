# Gatherly: complete project handoff

Snapshot date: **2026-12-22**. Written so that another developer or AI assistant can continue the work with no
other context. If this file and the code disagree, the code is right: fix this file.

Read order: this file, then `CLAUDE.md`, `docs/ENGINEERING-RULES.md`, `docs/ROADMAP.md`.

## 1. Where things stand (short version)

| Item                                                                                   | State                                                                                                                            |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Phase 0 (foundation)                                                                   | Done                                                                                                                             |
| Phase 1 (accounts, profile, friends, notifications, admin base)                        | Done, run on an Android emulator                                                                                                 |
| Phase 2 (circles, plans, feed, posts, search, saved, my content, activity, moderation) | Done, run on an Android emulator and compared with the live reference app (2026-12-21)                                           |
| Phase 3 (events, tickets, manual payments, refunds, payouts)                           | Done, main flows run on the emulator (2026-12-22)                                                                                |
| Phase 4 (chat, live updates, push)                                                     | **Built and tested, run on the emulator** (2026-12-22). Push is not proven on a phone: it needs Firebase and a development build |
| Phases 5 to 9                                                                          | Not started                                                                                                                      |
| Automated checks on 2026-12-22                                                         | `pnpm verify` and API contract drift pass (counts in section 13)                                                                 |
| Deployment                                                                             | Nothing is deployed anywhere                                                                                                     |
| Repository                                                                             | `https://github.com/Abdulhaadi123/gatherly` (**public**), branch `main`, first pushed 2026-12-18                                 |

**Immediately next:** the owner decides about committing and pushing the work after `daecafd`, then Phase 5 (Meet).
Phase 3 and 4 were compared with older captures of the reference app: the installed copy asks for an update, so
compare again once it is updated. Open differences are in `docs/UI-REFERENCE.md`.

## 2. The product

Gatherly is a clone of the behaviour of an app called **Circle Space** (an in-person meetups app for cities in
Pakistan): plans, events with tickets, circles (communities), a feed, chat, a swipe-style "Meet" tab, a voice
room, games and a small marketplace. The owner's goal is a professional, scalable version that matches the
reference app's **UI and functionality as closely as possible**.

- **Copy:** layout, navigation, flows, field limits, behaviour.
- **Never copy:** name, logo, artwork, wording, photos, fonts. Those stay our own (`docs/UI-REFERENCE.md`,
  "Brand swap points").
- "Gatherly" is a working name, not final (other apps use it).
- Languages: English and Arabic (RTL). Light and dark mode. City-based content.
- Study notes of the reference app (Roman Urdu / English), made by looking only:
  `circle-space-detailed-report.md` (every screen and button) and `circle-space-feature-list.md`.
- Screen captures of the reference app live in `design-reference/`. The folder is git-ignored and contains other
  people's faces: **never commit, upload or quote it**.

Business model seen in the reference: Meet Plus subscription (Rs 500 weekly, Rs 1,000 monthly), profile boost
(Rs 1,500 for 24 hours), a share of paid event tickets (the app shows hosts 85%), sponsorship.

## 3. Working rules (do not break these)

1. **Review Gate after every feature**: scalability, optimization, best practice, folder structure. Do the review,
   fix what it finds, write it in `docs/REVIEW-LOG.md`, then move on (`docs/ENGINEERING-RULES.md`).
2. **Do not commit, push, deploy, switch branches or add remotes unless the owner explicitly asks.**
3. Commit messages in this repository carry **no AI co-author trailer**.
4. **Google sign-in is paused.** The button exists and is disabled. Nothing may depend on it.
5. No secrets and no real personal data in the repository, logs or tests. The repository is public.
6. The reference app is **view only**: no swiping, liking, messaging, posting, joining, RSVP or payment there
   without the owner's explicit approval each time. Never type a real password or verification code for someone.
7. Test each phase as it is built (unit for logic, end to end for endpoints).
8. The owner writes in Roman Urdu mixed with English; reply in the same style, short and to the point.
9. The machine is Windows: use absolute paths.

## 4. Stack

| Part                             | Choice                                                                                                                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo                         | pnpm 12 workspaces + Turborepo. Node 22 (`.nvmrc` says 22.23.3)                                                                                                                  |
| API (`apps/api`)                 | NestJS 12 (**ESM**: relative imports end in `.js`), Express, Prisma 7, Zod 4, PostgreSQL 17, Redis 7 (ioredis), Argon2id (`@node-rs/argon2`), Vitest 4, oxlint, PGlite for tests |
| Mobile (`apps/mobile`)           | Expo SDK 58, React Native 0.88, React 19, Expo Router, TanStack Query 5, i18next, expo-image, expo-secure-store, Vitest, ESLint                                                  |
| Admin (`apps/admin`)             | Next.js 16 (Cache Components), React 19, Tailwind 4                                                                                                                              |
| Contract (`packages/api-client`) | OpenAPI exported from the API, types generated, consumed through its **built `dist`**                                                                                            |
| CI                               | `.github/workflows/ci.yml`: on pull requests and pushes to `main`; verify job plus a Docker image build job                                                                      |

Framework gotchas (these versions are newer than most training data):

- NestJS 12 is ESM. Tests use `vi.fn`, not Jest.
- Prisma 7: the schema is a **folder** `apps/api/prisma/schema/`; the client is generated into `apps/api/src/generated`.
- Next.js 16: live data needs `await io()` (from `next/cache`) inside `<Suspense>`.
- Expo SDK 58: install packages with `pnpm exec expo install <pkg>`; custom tab bars use `expo-router/ui`; the
  network layer rejects `{ uri, name, type }` file parts, so a picture is read into a `Blob` first.
- After the API contract changes, run `pnpm gen:api`. If mobile or admin still show old types, build the client:
  `npx tsc -p packages/api-client/tsconfig.json`.
- Android `Alert` shows at most three buttons.

## 5. Repository layout

```
apps/api/
  prisma/schema/*.prisma        database design for ALL phases (10 files)
  prisma/migrations/0001..0007
  src/
    main.ts bootstrap.ts app.module.ts
    config/                     env schema (production guards live here)
    common/                     auth decorators, crypto, filters, logging, pagination, pipes, throttle, zod, utils
    infrastructure/             prisma, redis, cache, mail, storage (adapters to the outside world)
    modules/<feature>/          controller, service(s), schemas (the API contract), mapper, module
    seed/                       cities, skills, prompts, interests
    scripts/                    create-admin, seed, export-openapi
    dev/                        dev stack: in-process Postgres, fake Redis, dev storage, demo data
  test/*.e2e-spec.ts            end-to-end tests; test/support/{test-app,helpers}.ts
apps/mobile/src/
  app/                          routes only (thin screens)
  features/<feature>/           queries, pure logic (+ spec), feature components
  components/ (ui/ primitives)  lib/  theme/  i18n/locales/{en,ar}.json
apps/admin/src/
  app/(dashboard)/...           pages   |  lib/actions.ts (server actions) lib/api.ts lib/session.ts lib/nav.ts
packages/api-client/            openapi.json, src/generated/schema.ts, src/index.ts
infra/docker-compose.yml        postgres:17, redis:7, mail catcher, MinIO
docs/                           roadmap, architecture, scalability, security, database, API contract, ADRs, this file
```

## 6. Running it

### Without installing services (what has been used so far)

```powershell
pnpm install
pnpm dev:stack     # builds the API, then :3000 with in-process Postgres, fake Redis, in-memory photos, emails printed
pnpm dev:admin     # :3001
```

The dev stack **forgets everything when it stops**. After a restart, an app that is still open holds stale lists:
reload it or sign out.

Demo data (`apps/api/src/dev/dev-stack.ts`, `demo-circles.ts`, `demo-feed.ts`); the shared local password and the
admin login are written in the header of `dev-stack.ts` and in `README.md` (local development only):

| Account                                                  | What it is                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `admin@gatherly.local`                                   | Super admin. Two-factor (TOTP) is set up on first sign-in                                |
| `member@demo.local`                                      | Approved, Multan, connected to the host, joined nothing. **Test the app as this person** |
| `host@demo.local`                                        | Approved, owns the five demo circles, wrote the demo posts and plans                     |
| `sara@demo.local`, `bilal@demo.local`, `hira@demo.local` | Waiting for approval (fills the admin queue)                                             |

Demo circles: Multan Coders, Weekend Cricket, Sketch and Chai (request to join), all in Multan; Board Game Night,
Street Food Trail in Lahore. Demo posts: one anonymous, one with a poll, one plain. Demo plans: "Chai after work"
(public), "Board games at mine" (friends only).

### With real services (Docker)

Copy each `.env.example` to `.env`, then `pnpm infra:up`, `pnpm db:migrate`, `pnpm dev:api`, `pnpm dev:admin`,
`pnpm dev:mobile`.

### Android emulator (Windows)

SDK at `C:/Android/Sdk`, AVD `Pixel_7`. `apps/mobile/.env` needs `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`.

```powershell
C:/Android/Sdk/emulator/emulator.exe -avd Pixel_7 -skin 1080x2400 -gpu swiftshader_indirect -no-snapshot-load
```

```powershell
$env:ANDROID_HOME='C:/Android/Sdk'; pnpm --dir apps/mobile exec expo start --offline --port 8081
```

```powershell
C:/Android/Sdk/platform-tools/adb.exe reverse tcp:8081 tcp:8081
```

```powershell
C:/Android/Sdk/platform-tools/adb.exe shell am start -a android.intent.action.VIEW -d "exp://127.0.0.1:8081"
```

The app has not been run on a real phone or on iOS.

### Checks

| Command                       | Does                                                                                                        |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `pnpm verify`                 | format check, lint, types, unit tests, e2e, build (everything CI runs except the contract and Docker steps) |
| `pnpm test` / `pnpm test:e2e` | unit tests everywhere / API end to end (PGlite, no Docker)                                                  |
| `pnpm gen:api`                | rebuild API, export OpenAPI, regenerate the client. Commit the result                                       |
| `pnpm format`                 | Prettier write                                                                                              |

## 7. API conventions

- Base path `/v1` (health is unversioned: `/health/live`, `/health/ready`). Swagger at `/docs` outside production.
- Every request and response has a **Zod schema** that validates, documents OpenAPI and types the clients
  (`ZodBody`, `ZodQuery`, `ZodResponse` in `common/zod/zod-http.ts`). Services never return raw rows: mappers do.
- Errors are always `{ "error": { "code", "message", "details?", "requestId" } }`. The app chooses its text from
  `code`, never from `message`.
- A global access-token guard protects everything. `@Public()` opens a route; `@AllowPending()` lets a
  not-yet-approved account use it (auth, `/me*`, photos, settings, notifications, devices). Everything else answers
  `403 profile_pending_approval`.
- Admin routes use a separate token and secret, mandatory TOTP, and `AdminRoute` / `AdminRoles`.
  `SUPER_ADMIN` passes every role check.
- Pagination is cursor based everywhere, no `OFFSET`. Two helpers: `pagination.ts` (`cursorArgs`, `toPage`, uuid
  cursor) and `keyset.ts` (opaque base64url cursor carrying the sort values; bad cursor gives `400 invalid_cursor`).
- Lists return `{ items, nextCursor }`. Pages are built with a fixed number of queries (no N+1).
- Modules use each other only through exported services, never each other's tables. Useful exports:
  `BlocksService.visibleTo(viewerId)`, `BlocksService.isBlockedEitherWay`, `ConnectionsService.friendsAmong /
friendIds / friendIdsPage / friendOf`, `CirclesService.postAccess / readableBy / cardsByIds`,
  `PlansService.assertVisible / visibleByIds`, `ReportsService.file`, `NotificationsService.notifySafely /
notifyManySafely / notifyOnceSafely`, `ImageUploadsService.createTicket / verify / url`, `AuditService.entry`.
- **Anonymity rule:** an anonymous post or comment never carries an author for anyone but its writer, and blocking
  never hides it (hiding it would reveal who wrote it). Moderators see the author.
- Blocking is symmetric; a blocked person and a missing person answer the same 404.
- Concurrency: counters (likes, votes, members, comments) change in the same transaction as their rows;
  `createMany({ skipDuplicates })` makes like, join and save idempotent; `SELECT ... FOR UPDATE` serialises the
  pending-circle cap and poll votes; admin decisions use conditional `updateMany`.
- Uploads are two steps: ask for a signed ticket, send bytes straight to storage, then name the key when creating.
  Keys live under `users/{userId}/{folder}/`; the server re-checks ownership, type (JPEG, PNG, WebP) and size
  (10 MB), and deletes a bad file. The phone shrinks a picture to 1920 px on its longer side before sending
  (`features/profile/photo-size.ts`).
- Signed picture links stay the same for half of `MEDIA_URL_TTL_SECONDS`, and the app caches a picture by its path
  (`lib/media.ts`, every upload has a new random name). Use `mediaSource(url)` for every picture from the server.
- Rate limits: a global limit plus `@Throttle` per write route. Redis storage in production.

## 8. Business rules by module

### Auth, account, profile, friends (Phase 1)

- Email + password. Argon2id. Common passwords refused. `acceptTerms: true` required at registration and time stored.
- Access token 15 minutes; refresh token 60 days, rotating, with reuse detection (10 s grace); at most 20 sessions.
- Email codes: 15 minutes, 5 attempts, 60 s resend cooldown. Login lockout after 5 attempts for 15 minutes, keyed by
  IP + email. If Redis is down, lockout and revocation checks fail open (logged).
- Onboarding: `POST /me/onboarding/complete` needs date of birth, gender, city and photo, else
  `422 onboarding_incomplete` with `details.missing`. Admin cannot approve a profile never sent for review.
- Age 18 to 100. Birthday and gender are set once; name and gender change only through an admin request.
- Up to 6 photos, exactly one main. Teach and learn: 5 skills each. 3 conversation starters.
- Friend code: 8 characters, valid 3 days. At most 200 pending requests sent; 30-day cooldown after a decline.
- Account: deactivate (sign-in reactivates) or delete (personal data erased, anonymous shell kept).
- User statuses: `PENDING_APPROVAL`, `ACTIVE`, `SUSPENDED`, `BANNED`, `DEACTIVATED`, `DELETED`.
- Report reasons: `REPORT_REASONS` in `modules/friends/friends.schemas.ts`.

### Circles (`modules/circles`: `circles.service`, `membership.service`, `invites.service`)

- Create: name 3 to 26 characters, description at most 45 words (600 characters), one of 12 categories
  (`TECHNOLOGY, BUSINESS, ARTS_CULTURE, SPORTS_FITNESS, EDUCATION, SOCIAL, HOBBIES, GAMING, FOOD_COOKING,
TRAVEL_OUTDOORS, WELLNESS, OTHER`), skill or explicit "no specific skill" (`skillId: null`), cover required,
  show-creator checkbox. The person needs a city (`409 city_required`).
- New circles are `PENDING` until an admin decides (`APPROVED` / `REJECTED`, later `ARCHIVED`). At most 3 pending per
  person. A name is unique per city among pending and approved ones, ignoring case. Only the creator can see a circle
  that is not approved, including the reviewer's note.
- Discover: approved circles, own city first then other cities, biggest first; ones you are in, asked for or were
  banned from are hidden unless `includeJoined` (search uses it). `q`, `category`, `cityId` filters.
- Join is instant, or a request when the circle `requiresApproval` (set by the admin at approval). Owner and admins
  accept or decline. The owner cannot leave. Re-asking within a day does not notify again. Banned cannot rejoin.
- "Run by" shows only if the creator chose it and there is no block.
- Invites: members only; each sender invites a given friend to a circle once; non-friends and people already inside
  are skipped silently; at most 50 per call.

### Posts, comments, polls (`modules/posts`)

- Post: up to 5,000 characters, optional one picture, optional poll (2 to 6 distinct options of up to 80 characters,
  optionally multiple choice), optional anonymity. Needs text, picture or poll. Either activity feed or one circle
  (members only). `isGlobal` applies to the activity feed only.
- Comment: up to 2,000 characters, optional picture, optional anonymity. Oldest first. **No GIF comments** (needs a provider).
- Replies: one level deep. `GET /posts/:id/comments` lists the post's own comments, each with `replyCount`;
  `?parentId=` lists the replies to one comment. Answering a reply joins its thread. Removing a comment (by its
  author or a moderator) removes its replies too and lowers the post's count by all of them (`comment-thread.ts`).
  A block hides named replies and their counts; anonymous ones stay.
- Comment likes: `PUT|DELETE /posts/:id/comments/:commentId/like`, idempotent, counter kept in the same transaction
  (`comments.likeCount`, table `comment_likes`). A comment the viewer may not see answers `comment_not_found`.
- Notifications: the person answered gets `post_reply` (or `post_reply_anonymous`); the post author hears once, so
  not twice when the answer was to them.
- Activity feed = posts of my city, plus global posts when the switch is on (or when I have no city).
  `latest` = newest first. `recommended` = most liked of the last 30 days, then older ones newest first.
- Circle posts: members read and write; an open circle can be read before joining; a request-to-join circle keeps
  them for members; banned people neither read nor write.
- "New here" badge: author approved within the last 14 days.
- Likes and votes are idempotent; voting replaces your whole choice; an empty list removes it.
- Delete is a soft delete (`deletedAt`). No editing.
- The post author gets a notification for comments (without a name when the comment is anonymous).
- `GET /posts/mine` (`in=feed|circle`) and `GET /posts/liked` feed My content and Your activity.

### Plans and skill exchange (`modules/plans`)

- Activities: `coffee, food, sports, games, walk, custom` (main) and `cinema, work_study, badminton, padel, cricket,
football, gym, book_club` (more). `custom` needs its own words (60).
- Skill exchange: a skill plus `TEACH`, `LEARN` or `PRACTICE`.
- Title 3 to 200; up to 10 friends coming along; up to 10 tagged connections; friends-only (default on);
  first-timers-welcome; day from today to the next 6 days (server tolerates one day either side for time zones);
  area up to 120; optional cover; optional circle.
- Lives 7 days. Nothing runs on a timer: `EXPIRED` is computed when read. Delete = `CANCELLED`.
- Who sees it: the author; for a circle plan, people who can read the circle; for a city plan, everyone in the city,
  or with friends-only the author's connections and tagged people. Friends-only is ignored for circle plans. Anyone
  who may not see it gets `plan_not_found`.
- Joining is a request; the author accepts or declines; a decline stays. Leaving removes a request or membership.
  Only the author and people who are in see the participant list (first 50).
- A tagged friend accepts or declines showing their name.
- Notifications: tagged people; on a friends-only plan also the author's connections (up to 500); join request to the
  author at most once a day per person; acceptance to the requester.
- The deck (Discover > Plans shows one card at a time): `GET /plans/deck` = my city's plans I may see that are not mine,
  not asked for and not skipped. `PUT /plans/:id/skip` swipes past a plan (idempotent, stored in `plan_skips`);
  `DELETE /plans/skips` brings them back. The page also says `hasSkipped`. Swiping right calls the normal join.
  Plans carry `interestedCount` (in or asked), counted with one grouped query per page.
  **Not built:** the weekly "plans to start a conversation on" progress card (needs chat, Phase 4).

### Events and payments (`modules/events`, `modules/payments`, `admin-payments.*`)

- Event: title 3 to 200, description 10 to 5,000 (bank details refused), one of 8 categories, cover, start and end
  (at most 7 days), public `area` and private `venue`, audience (Everyone, Men only, Women only; never changes),
  registration closes N hours before (default 4), optional capacity and approval, up to 5 co-hosts (connections),
  up to 5 ticket types (at least Rs 300). Paid events need a payout account first.
- The venue is returned only to the hosts and to confirmed seats. Cancelled events stay visible to those involved.
  `ENDED` is computed when read.
- One registration per person per event, so repeating a request changes nothing. Seats are taken by one conditional
  `UPDATE` (`seats.ts`). An unpaid seat is held 24 hours and given up lazily when someone else needs it.
- Payment is manual (ADR 0005): transfer, then transaction number and receipt picture; finance verifies. Everything
  that changes one person's seat takes the row lock (`lockRegistration`). The ledger splits the price into the host
  share and the platform fee (`app_settings.platform_fee_bps`, default 1500).
- Cancelling an event (host or moderator) opens a refund for every verified payment. Refunds: open, approved, paid
  (paid reverses the ledger entries and frees the seat). Payouts only include ended events with no open refund.
- After the event, confirmed attendees rate the host once; `GET /events/top-hosts` ranks the city's hosts.
- Extras: photo wall after an event (people who went), circle gallery, "ask someone to come" (invite), editing and
  duplicating an event, co-host invites, admin events page (feature or cancel). A refunded person may ask again.
- Refund decisions notify the buyer (`event_refund_approved | rejected | sent`).
- **Not built:** hostless (auto) events and user tiers, payment gateway, reporting a single event photo.

### Chat and push (`modules/chat`, `modules/push`, Phase 4)

- Five kinds: `direct` (between connections), `group` (name up to 60, at most 50 people, admins add and remove),
  `circle`, `event` (hosts and confirmed seats) and `plan` (author and people who are in). `chat-access.service.ts`
  is the only place that decides who is in which chat: circle, event and plan chats follow the circle, seat or plan,
  so leaving takes the chat away at once. A direct chat closes when blocked or no longer connected.
- Messages: text (4,000), photo, voice note (5 minutes), poll (2 to 6 options), `@all`, reply, delete your own,
  8 fixed reactions, report, read receipts, mute for some hours or until turned on again. Circle admins and event
  hosts carry a badge (`senderRole`). The unread badge counts no further than 100 per chat.
- Live: WebSocket `/ws`. The first message is `{type:'auth', token}`; then `subscribe`, `unsubscribe`, `typing`.
  The server sends ids only (`message`, `changed`, `typing`, `read`, `inbox`) and the app re-reads over REST, so
  blocking and visibility rules have one home. `REALTIME_BUS=redis` is needed with more than one API instance.
- Push: `PUSH_PROVIDER=log` (default) or `expo` (`EXPO_ACCESS_TOKEN` optional). Texts per type in English and Arabic
  (`push.templates.ts`), the person's switches are honoured, dead tokens are deleted, and sending never blocks a request.
- **Not built:** GIFs (needs a Giphy key), voice chat and games inside chat (Phase 7).

### Saved (`modules/saved`)

`GET /saved/summary` returns how many bookmarks the person has (the number on the Saved screen).

Bookmarks for `circle`, `plan`, `person`. Saving needs the thing to be visible now; the lists filter visibility
again when read. Idempotent.

### Admin and moderation (`modules/admin`)

- Roles: `SUPER_ADMIN, ADMIN, MODERATOR, FINANCE, SUPPORT`.
- Users: list, detail, approve, request changes, suspend (ADMIN, MODERATOR), ban and restore (ADMIN).
- Circles queue (ADMIN, MODERATOR): approve (optionally as request-to-join), reject with reason, archive.
- Reports (ADMIN, MODERATOR): list with the reported content, resolve, and `POST /admin/reports/:id/take-down`, which
  soft-deletes a post or comment or cancels a plan, closes every open report on it and writes the audit row in one
  transaction. Other report targets answer `cannot_take_down`.
- Change requests (ADMIN, SUPPORT). Audit log (ADMIN).

## 9. Endpoints (187 operations; `packages/api-client/openapi.json` is authoritative)

- **auth**: `POST /auth/email/register|login|verify|resend`, `POST /auth/refresh|logout|logout-all`,
  `POST /auth/password/forgot|reset|change`, `GET /auth/methods`
- **account**: `POST /me/deactivate`, `POST /me/delete-account`
- **me**: `GET|PATCH /me`, `POST /me/onboarding/complete`, `PUT /me/skills|interests|prompts`,
  `GET|PATCH /me/settings`, `GET|POST /me/change-requests`, `POST /me/photos/upload-url`, `POST /me/photos`,
  `PATCH|DELETE /me/photos/{id}`
- **users and friends**: `GET /users/{id}`, `PUT|DELETE /users/{id}/block`, `POST /users/{id}/report`,
  `GET /me/blocked`, `POST /me/friend-code`, `POST /friends/lookup`, `GET|POST /connections`,
  `GET /connections/requests|sent`, `POST /connections/{id}/respond`, `DELETE /connections/{id}`
- **circles**: `GET|POST /circles`, `GET /circles/mine`, `POST /circles/cover-upload-url`, `GET /circles/{id}`,
  `POST /circles/{id}/join`, `DELETE /circles/{id}/membership`, `GET /circles/{id}/members|requests|invitable`,
  `POST /circles/{id}/requests/{userId}`, `POST /circles/{id}/invites`
- **posts**: `GET|POST /posts`, `GET /posts/mine|liked`, `POST /posts/image-upload-url`, `GET|DELETE /posts/{id}`,
  `PUT|DELETE /posts/{id}/like`, `GET /posts/{id}/likes`, `PUT /posts/{id}/poll-vote`, `GET|POST /posts/{id}/comments`,
  `DELETE /posts/{id}/comments/{commentId}`, `POST /posts/{id}/report`, `POST /posts/{id}/comments/{commentId}/report`
- **plans**: `GET|POST /plans`, `GET /plans/mine|joined`, `POST /plans/cover-upload-url`, `GET|DELETE /plans/{id}`,
  `POST /plans/{id}/join`, `DELETE /plans/{id}/participation`, `GET /plans/{id}/requests`,
  `POST /plans/{id}/requests/{userId}`, `POST /plans/{id}/tag`, `POST /plans/{id}/report`
- **saved**: `GET /saved/circles|plans|people`, `GET|PUT|DELETE /saved/{circle|plan|person}/{targetId}`
- **notifications**: `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read`,
  `POST /devices`, `DELETE /devices/{id}`
- **reference data** (public, `?lang=en|ar`): `GET /cities|skills|prompts|interests`
- **admin**: `POST /admin/auth/login`, `GET /admin/auth/me`, `POST /admin/auth/2fa/setup|confirm`,
  `GET /admin/users[/{id}]`, `POST /admin/users/{id}/approve|request-changes|suspend|ban|restore`,
  `GET /admin/change-requests`, `PATCH /admin/change-requests/{id}`, `GET /admin/reports`,
  `PATCH /admin/reports/{id}`, `POST /admin/reports/{id}/take-down`, `GET /admin/circles`,
  `PATCH /admin/circles/{id}`, `POST /admin/circles/{id}/archive`, `GET /admin/audit-logs`
- **events, payments, chat**: listed in `docs/API-CONTRACT.md` (also `/saved/events`, `/me/payout-account`,
  `/me/earnings`, admin `/admin/events|payments|refunds|payouts|payment-instructions`)
- **other**: `GET /health/live|ready`, `GET /meta/app-config`

Search has no endpoint of its own: the app calls `GET /circles` and `GET /plans` with `q` and, for a topic shortcut,
`topic` (`coffee`, `boardGames`, `art`, `sports`).

Notification types: the keys under `notifications.types` in the app's `en.json`; add a push template and an English
and Arabic title with every new one. Each carries `data.route`; the app follows only allow-listed routes.

## 10. Database

Designed for every phase up front (about 70 tables). Files in `apps/api/prisma/schema/`: `identity` (users, auth,
sessions, profile, friends, blocks, reports, saved items, notifications), `community` (circles, members, invites,
photos, posts, images, likes, comments, polls, votes), `plans`, `events`, `chat`, `meet`, `payments`, `games`,
`trust-market`, `growth-admin` (promos, settings, admin users, audit log). Ids are UUID v7.

| Migration                   | Content                                                                |
| --------------------------- | ---------------------------------------------------------------------- |
| 0001_init                   | All tables                                                             |
| 0002_integrity_and_search   | Check constraints, partial unique indexes, `pg_trgm`                   |
| 0003_phase1_auth_and_social | Phase 1 auth and social additions                                      |
| 0004_onboarding_complete    | `onboardingCompletedAt`, `termsAcceptedAt`                             |
| 0005_circles                | `reviewNote`, discover and roster indexes, unique circle name per city |
| 0006_feed                   | Partial indexes for latest, global and top feeds                       |
| 0007_plans                  | Partial indexes for city plans and circle plans                        |
| 0008_comment_likes          | `comment_likes`, `comments.likeCount`, thread indexes                  |
| 0009_plan_skips             | `plan_skips` (plans swiped past in the deck)                           |
| 0010_payment_due            | `registrations.paymentDueAt`                                           |
| 0011_chat_rooms             | One chat per circle, event and plan; index for unread counts           |

Change the database only with a **new** migration (never edit an applied one), and add a test to
`test/migrations.e2e-spec.ts` when it adds a rule. Production applies them with `pnpm --filter @gatherly/api db:deploy`.

## 11. Mobile app

### Navigation and state

- `app/_layout.tsx` decides the area from the sign-in state (`features/auth/auth-gate.ts`): `auth`, `onboarding`,
  `pending`, `app`. Every route is registered there inside `Stack.Protected`; a new screen must be added to it.
- Tabs: Home, Discover, Meet (raised middle button), Chat, Profile. **Meet is "coming soon"** (Phase 5).
- Tokens in secure storage; one refresh at a time (`session-manager.ts`). Call the API with
  `request(() => api.GET('/v1/...'))` (`lib/api.ts`), which throws `ApiError` with a stable `code`.
- Server state is React Query; lists use `pagedQuery` + `flattenPages` (`lib/paging.ts`) and `FlatList`.
- Local preferences (`lib/prefs.ts`): language, dark mode, global posts switch, dismissed explore card.
- All text in `i18n/locales/en.json` and `ar.json`. `i18n/keys.spec.ts` scans the source for missing keys (dynamic
  keys are listed in it); `language.spec.ts` checks English and Arabic have the same keys (plural suffixes aside).
- Styles use `theme/tokens.ts` only (light: background `#FAF7F2`, primary `#6B4FD8`, radius 24 cards, pill buttons).

### Screens

| Route                                                                                                        | What it does                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `(auth)/welcome, sign-in, sign-up, forgot-password, reset-password`, `verify-email`, `onboarding`, `pending` | Two-step sign-up, five-step onboarding, waiting for approval                                                                                                       |
| `(tabs)/index` (Home)                                                                                        | Greeting and bell, "Quiet week with your friends" card (opens a friends plan), dismissable explore card, Recommended/Latest, Global posts switch, feed, "+" button |
| `(tabs)/discover`                                                                                            | Underline tabs Plans, Events, Circles, Thrift (opens on Plans; `?tab=` picks one). Plans and Circles live. Search button                                           |
| `(tabs)/profile`, `profile/*`, `settings/*`, `connections/*`, `users/[id]`, `notifications`                  | Phase 1 screens. Profile links to My posts; Settings has "Activity and content" (activity, my content, saved)                                                      |
| `circles/new`, `circles/mine`, `circles/[id]`, `circles/[id]/invite`, `circles/[id]/requests`                | Three-step create; circle page with Main, Posts, Events (later), Voice room (later), About; invite friends; requests for admins                                    |
| `posts/new`, `posts/[id]`, `posts/[id]/likes`                                                                | Composer; post with comments; who liked                                                                                                                            |
| `plans/new`, `plans/[id]`, `plans/[id]/requests`                                                             | Three-step wizard (activity or skill exchange, details, preview); plan page; join requests                                                                         |
| `search`                                                                                                     | Own city, plans and circles, topic shortcuts Coffee, Board games, Art, Sports                                                                                      |
| `saved`                                                                                                      | All (newest of each), circles, plans, people                                                                                                                       |
| `my-content`                                                                                                 | Plans, circle posts, feed posts (anonymous too)                                                                                                                    |
| `activity`                                                                                                   | My circles, liked posts, plans I asked to join or am in                                                                                                            |
| `(tabs)/chat`, `chats/new`, `chats/new-group`, `chats/[id]`, `chats/[id]/info`                               | People, Circles and Events lists; a conversation; its details, mute and members                                                                                    |
| `events/new`, `events/[id]/*`, `tickets`, `payout-account`                                                   | Event wizard, event page (guest list, edit, pay, refund), tickets (All, Plans, Events), payout account                                                             |

The "+" menu (`components/CreateButton.tsx`): Plan, Community, Post and Event work; Sell something shows "soon".

Feature folders: `auth, chat, circles, events, friends, home, notifications, onboarding, plans, posts, profile, saved,
settings`.
Shared pieces worth reusing: `PagedList`, `WizardFrame`, `FormScreen`, `ui/*`, `ui/ZoomableImage`,
`features/posts/ReportSheet`, `features/saved/SaveButton`, `features/profile/upload.ts` (`sendToStorage`).

## 12. Admin panel

Next.js, port 3001. The admin token is an `httpOnly`, `SameSite=Strict` cookie; changes are server actions in
`lib/actions.ts`; role checks happen in the API. Pages: overview, users, user detail, change requests, **circles**
(review queue, approve, reject, archive), **events** (feature, cancel), **payments** (receipts, refunds, payouts,
"Where buyers pay"), reports (shows the content, **Take it down**), audit log, login, 2FA setup. Sections for later
phases show a placeholder (`[section]`). Every route folder under `(dashboard)` needs its own `loading.tsx`
(`export { PageLoading as default } from '@/components/ui';`): one shared file does not cover navigation in
Next.js 16.

## 13. Tests, review and docs

| Suite                                                    | Count on 2026-12-22 |
| -------------------------------------------------------- | ------------------- |
| API e2e (16 files, real HTTP, real migrations on PGlite) | 271                 |
| API unit                                                 | 78 (11 files)       |
| Mobile unit                                              | 149 (23 files)      |
| Admin / api-client                                       | 5 / 7               |

`test/spike.e2e-spec.ts` sends 500 seat requests at once for 100 seats. PGlite has one connection, so it proves no
overselling and no errors, not timing: that needs the staging load test in `docs/SCALABILITY.md`.

Phase 2 e2e files: `circles`, `posts` (includes replies and comment likes), `plans` (includes the deck), `saved`, `moderation`. Helpers:
`activeUser`, `signUp`, `createAdmin` in `test/support/helpers.ts`; `ctx.countQueries(fn)` in `test-app.ts` guards
against N+1. Call `seedReferenceData` in specs that need cities or skills; display names need 2+ characters. PGlite
serves one connection, so true parallel races are covered by constraints and conditional updates, not by timing.

Review Gate findings already fixed for circles: atomic pending cap, join-request re-notify limited to once a day,
"Run by" hidden across blocks, invites go through `ConnectionsService`, member list respects blocks.

`docs/REVIEW-LOG.md` has the Phase 2 Review Gate and the findings of the emulator run.

## 14. Next steps, in order

### A. Seen working on the emulator (2026-12-18)

Sign-in; Home; likes and likes list; poll vote; named and anonymous comments; reporting a post; writing a post with a
poll and deleting it; plans list and page; asking to join; saving; the plan wizard and skill exchange, including the
back button; circles: join, welcome sheet, posting inside, people, invite list, request to join, creating one with a
cover; admin approval and the notification it sends; the host accepting a plan request and a circle request; search;
saved; my content; your activity; notifications; dark mode; Arabic (RTL). Admin in a browser: sign-in with 2FA, circle
approval, report take-down, audit log.

### B. Not yet seen on a device

Pictures on posts and comments; reporting a comment; sending a circle invite; a plan created inside a circle; tagging a
friend on a plan; the share sheet; a real phone; iOS.

### C. Then

1. Remaining reference differences (`docs/UI-REFERENCE.md`): GIF comments, the plan deck's weekly progress card,
   profile counters, the Home events section, Discover's ticket button (Phase 3).
2. CI on GitHub passed for the first push (commit `7681814`, including the Docker images job). Dependabot has 11 pull
   requests open: review them before merging any.
3. Phase 3: events, tickets, payments (`docs/ROADMAP.md`). Decide the payment method first (ADR 0005).

### Seen working on the emulator on 2026-12-21

Comments with Like and Reply, a reply thread opening and a reply being sent; the plan deck: swipe left (skip), swipe
right (asks to join), the Skip button, the empty state; the circle page (cover, facts, About card, Run by, Events tab);
search (Cancel, tinted tabs, topic chips, a topic search); My content, Saved and Your activity; the plan wizard,
post composer and circle wizard first steps.

### Seen working on the emulator on 2026-12-22 (Phase 3)

Discover > Events; an event page; RSVP on a free event (the exact place appears); asking for a paid ticket and the
payment screen; Tickets (Going). **Not yet seen on a device:** publishing from the event wizard (needs picking a
picture), sending a receipt, the guest list, refund and payout account screens, the admin Payments page.

Before real money: set "Where buyers pay" on the admin Payments page; until then the app will not let anyone send
a receipt.

### Seen working on the emulator on 2026-12-22 (Phase 3 rest and Phase 4)

Publishing an event from the wizard; editing it; guest list; receipt, admin verify, venue appearing; refund asked,
approved and sent; Tickets filters; the admin pages. Chat: the three lists, live messages, poll vote, seen, active
now, reactions, reply, delete, info screens, voice note, photo and camera, a large photo arriving shrunk, circle
admin badge, "Stay on topic".

**Not yet seen on a device:** pictures on posts and comments, event photo wall, invites and duplicating, a rejected
receipt, payouts (needs a finished event), push delivery, a real phone, iOS.

### Emulator tips

- Start Expo **without** `CI=1`, or file changes are not picked up. If Expo Go says "Failed to download remote
  update", reopen `exp://127.0.0.1:8081` once the first bundle has finished.

- Expo Go's floating "Tools" button covers the top right bell: drag it aside.
- After restarting the dev stack, sign in again. Cities and skills are HTTP-cached for an hour, so old ids cause
  `unknown_skill`: run `adb shell pm trim-caches 100000M` and reopen the app.
- The first load on `swiftshader_indirect` is slow and may show "System UI isn't responding": choose Wait.

## 15. Known gaps, limits and open decisions

- Reference lists are cached for an hour on phones (`Cache-Control: max-age=3600`); only onboarding recovers from a
  stale id.
- Admin overview has no "circles waiting" counter; Next.js in development reports "uncached data outside Suspense"
  on dashboard pages.
- No GIF comments or chat GIFs, no link previews.

- No way yet to edit a circle, post or plan; no way to remove or ban a circle member or appoint circle admins.
- Circle photo gallery stays empty until events. Voice room is Phase 7.
- "Your activity" has no photos yet. The profile has no meetup, plan and community counters.
- Share sends text only (no deep links yet).
- Push is built but never delivered to a phone: it needs a Firebase project and a development build. Face check is "coming soon" (Phase 6). No Apple sign-in yet.
- Arabic strings are a first draft; an Arabic font is not chosen; dark colours are a first pass.
- No CAPTCHA, no admin password reset (re-run `admin:create`), no server-side image re-encoding or moderation.
- Logo, icons and splash are placeholders.
- Open decisions: voice provider (ADR 0007), final name. To be confirmed by the owner: manual payments (ADR 0005)
  and chat built in house (ADR 0006).

## 16. Infrastructure to request before staging

| Need                                                                         | Used for                                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Server or VPS (Ubuntu, 2 vCPU, 4 GB) and a domain with DNS access            | API and admin panel                                                                   |
| PostgreSQL 17 (for example Amazon RDS `db.t4g.small`, `pg_trgm`, backups on) | `DATABASE_URL`                                                                        |
| Redis 7 (for example ElastiCache `cache.t4g.micro`)                          | `REDIS_URL`                                                                           |
| S3 or Cloudflare R2 bucket and keys                                          | `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` |
| SMTP (SES, Resend or other)                                                  | `SMTP_URL`, `MAIL_FROM`                                                               |
| Apple Developer account, Google Play Console, Expo account                   | store releases and builds                                                             |
| Firebase project and Apple APNs key                                          | push (Phase 4)                                                                        |
| Payment gateway (Safepay, JazzCash, Easypaisa)                               | automatic ticket payments (manual works today)                                        |
| Giphy key; LiveKit or Agora account                                          | GIFs; voice rooms (Phase 7)                                                           |

PostgreSQL and Redis can start as Docker containers on the same server if budget is tight. Keep both private.

Secrets we generate ourselves: `JWT_ACCESS_SECRET`, `JWT_ADMIN_SECRET` (different), `ENCRYPTION_KEY` (32 bytes,
base64). The values in `.env.example` and `dev-stack.ts` are **public**: never use them outside local development.
With `NODE_ENV=production` the API refuses `memory` storage, `log` mail, in-memory throttling and `dev-` JWT
secrets or the sample `ENCRYPTION_KEY`.

## 17. History

| When             | What                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Earlier          | Studied the reference app; scope and roadmap written                                                                                                 |
| Commit `7d0becc` | Phase 0 foundation                                                                                                                                   |
| Commit `b214a30` | Phase 1: accounts, profiles, friends, notifications, admin back office                                                                               |
| Commit `25565ee` | Header buttons wrapping fix (found on the emulator)                                                                                                  |
| Commit `c2a0e8c` | Sign-up and onboarding rebuilt after studying the reference sign-up; verified on the emulator                                                        |
| 2026-12-16 to 18 | Phase 2 built: circles, posts and feed, plans and skill exchange, saved, search, my content, activity, admin circle queue and moderation, with tests |
| 2026-12-18       | All checks pass; Phase 2 committed and the repository pushed for the first time                                                                      |
| 2026-12-18       | Emulator run of Phase 2; four bugs found and fixed (see the review log)                                                                              |
| 2026-12-21       | Phase 2 matched to the live reference app                                                                                                            |
| Commit `daecafd` | Phase 3: events, tickets and manual payments                                                                                                         |
| 2026-12-22       | Phase 3 extras, Phase 4 chat and push, reference matching, full test pass and optimizations (not yet committed)                                      |
