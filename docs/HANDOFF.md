# Gatherly: complete project handoff

Snapshot date: **2026-12-24**. Written so that another developer or AI assistant can continue the work with no
other context. If this file and the code disagree, the code is right: fix this file.

Read order: this file, then `CLAUDE.md`, `docs/ENGINEERING-RULES.md`, `docs/ROADMAP.md`.

## 1. Where things stand (short version)

| Item                                                                                   | State                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 0 (foundation)                                                                   | Done                                                                                                                                                                                                                                                                          |
| Phase 1 (accounts, profile, friends, notifications, admin base)                        | Done, run on an Android emulator                                                                                                                                                                                                                                              |
| Phase 2 (circles, plans, feed, posts, search, saved, my content, activity, moderation) | Done, run on an Android emulator and compared with the live reference app (2026-12-21)                                                                                                                                                                                        |
| Phase 3 (events, tickets, manual payments, refunds, payouts)                           | Done, main flows run on the emulator (2026-12-22)                                                                                                                                                                                                                             |
| Phase 4 (chat, live updates, push)                                                     | **Built and tested, run on the emulator** (2026-12-22). Push is not proven on a phone: it needs an EAS project id, Firebase and a development build                                                                                                                           |
| Phase 5 (Meet and revenue)                                                             | **Built, tested, and compared again with the live reference** (2026-12-22). Real purchases wait for store accounts and RevenueCat                                                                                                                                             |
| Phase 6 (trust and safety)                                                             | **Built, tested, and compared with the live reference** (2026-12-22)                                                                                                                                                                                                          |
| Audit of Phases 0 to 6                                                                 | **Done** (2026-12-23): every module read again, problems fixed, screens compared with the reference. See `docs/REVIEW-LOG.md`                                                                                                                                                 |
| Phase 7 (voice room and games)                                                         | **Built and tested, run on the emulator** (2026-12-23), with calls between two people and event compliments. Voice rooms and calls work without sound until there is a LiveKit account and a build of our own                                                                 |
| Phase 8 (thrift and growth)                                                            | **Built, tested, run on the emulator and compared with the live reference** (2026-12-23). GIFs wait for a Giphy key                                                                                                                                                           |
| Phase 9 (hardening)                                                                    | **Built and tested as far as a laptop allows** (2026-12-23): load tools, year-size database check, metrics and alerts, erasure, word filter, backups, public pages, runbook. Left: everything that needs a cloud, a store account or a lawyer (`docs/STORE-SUBMISSION.md`)    |
| Audit of the whole product                                                             | **Done** (2026-12-23): API, app and admin panel. See `docs/REVIEW-LOG.md`                                                                                                                                                                                                     |
| The Lounge, games night, running a circle, editing                                     | **Built, tested, seen on the emulator** (2026-12-24): one circle per city with a chat, a weekly event without a host, editing circles and posts, closing a plan, circle admins, removing members, signing out everywhere                                                      |
| Weekly plans card, badges, automatic face check                                        | **Built, tested, seen on the emulator** (2026-12-24): "plans this week" with the Social Starter badge, Founding member and Moderator, a face check that answers by itself (ADR 0008). A real face on a real phone is still to be tried                                        |
| Ready for 100,000 people                                                               | **Done as far as a laptop allows** (2026-12-24): every page and every timed job measured with 100,000 members, a crowd far too large survived. See `docs/SCALABILITY.md`. The staging run is still to be done                                                                 |
| New circle, voice room, speed of the app                                               | **Built, tested, seen on the emulator** (2026-12-24): creating a circle and the voice room as in the reference, circles led on a profile, small photo copies, fewer requests from every phone. Running a circle of one's own could not be compared (`docs/REFERENCE-GAPS.md`) |
| Automated checks on 2026-12-24                                                         | **All pass**: format, lint, types, unit (API 263, mobile 249, admin 3, api-client 10), API e2e 457, production builds of all four, the local load test                                                                                                                        |
| Deployment                                                                             | Nothing is deployed anywhere                                                                                                                                                                                                                                                  |
| Repository                                                                             | `https://github.com/Abdulhaadi123/gatherly` (**public**), branch `main`, first pushed 2026-12-18                                                                                                                                                                              |

**Security incident (2026-12-22):** somebody using the owner's GitHub account force-pushed hidden malicious code to
`main` and to Dependabot branches (13:34 PKT). `main` was put back to the clean `cc5980e` on 2026-12-23 (10:19 PKT).
The last infected branch (Dependabot's for eslint, pull request 10) was deleted on 2026-12-24; every branch and pull request was read
again that day and none has the code any more. **GitHub keeps the old commits of pull requests 10 and 12: never check those out.** A
computer that pulled or cloned the repository between those two times and ran it should be treated as compromised. CI never ran the
code (every infected run stopped at the format check). Signs of it: files named `init`, `node init` in package scripts,
`config.bat` in `.gitignore`, a very long line behind spaces in a config file. Look for them before trusting a branch, and compare
`git ls-remote` with the commit you expect.

**Immediately next:** everything built so far is on `main`. No phase is left to build. What remains needs an account, a key or a decision (section 16): hosting and a staging load test, real
sound (LiveKit, ADR 0007), GIFs (Giphy), purchases (RevenueCat and the stores), push to a real phone (Expo and
Firebase), a first run on a real phone and on iOS. Open differences are in `docs/REFERENCE-GAPS.md`.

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
(Rs 1,500 for 12 hours), Meet Premium (Rs 2,000 monthly), a share of paid event tickets (the app shows hosts 85%), sponsorship.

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
  prisma/migrations/0001..0039
  src/
    main.ts bootstrap.ts app.module.ts
    config/                     env schema (production guards live here)
    common/                     auth decorators, crypto, filters, logging, pagination, pipes, throttle, zod, utils
    infrastructure/             prisma, redis, cache, mail, storage (adapters to the outside world)
    modules/<feature>/          controller, service(s), schemas (the API contract), mapper, module
    seed/                       cities, skills, prompts, interests
    scripts/                    create-admin, seed, export-openapi
    dev/                        dev stack: in-process Postgres, fake Redis, dev storage, demo data; load/ = load tools
  test/*.e2e-spec.ts            end-to-end tests; test/support/{test-app,helpers}.ts
apps/mobile/src/
  app/                          routes only (thin screens)
  features/<feature>/           queries, pure logic (+ spec), feature components
  components/ (ui/ primitives)  lib/  theme/  i18n/locales/{en,ar}.json
apps/admin/src/
  app/(dashboard)/...           pages   |  lib/actions/ (server actions) lib/api.ts lib/session.ts lib/nav.ts
packages/api-client/            openapi.json, src/generated/schema.ts, src/index.ts
infra/docker-compose.yml        postgres:17, redis:7, mail catcher, MinIO
infra/backup, infra/monitoring  daily dump and restore drill; alert rules
site/                           public pages: terms, privacy, guidelines, support, status (`node site/build.mjs`)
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
- A database without a free connection answers `503 busy` with `Retry-After` (`isDatabaseBusy` in `common/prisma/errors.ts`),
  not a 500.
- A global access-token guard protects everything. `@Public()` opens a route; `@AllowPending()` lets a
  not-yet-approved account use it (auth, `/me*`, photos, settings, notifications, devices). Everything else answers
  `403 profile_pending_approval`.
- Admin routes use a separate token and secret, mandatory TOTP, and `AdminRoute` / `AdminRoles`.
  `SUPER_ADMIN` passes every role check.
- Pagination is cursor based everywhere, no `OFFSET`. Two helpers: `pagination.ts` (`cursorArgs`, `toPage`, uuid
  cursor) and `keyset.ts` (opaque base64url cursor carrying the sort values; bad cursor gives `400 invalid_cursor`).
- Lists return `{ items, nextCursor }`. Pages are built with a fixed number of queries (no N+1), in **two steps**: the ids of
  the page, then the rows (`inOrder`). Why, and the other rules for reading: `docs/ENGINEERING-RULES.md`.
- Relations are joined in one statement (Prisma preview feature `relationJoins`, on in `base.prisma`). Statements that come all
  the time are prepared (`statement-names.ts`); behind an old pooler set `DATABASE_NAMED_STATEMENTS=false`.
- A server with more than `MAX_OPEN_REQUESTS` (500) open requests answers `503 busy` before any work (`common/http/shed-load.ts`).
- `CacheService.remember` for what many people look at; `PresenceService` for who is active (Redis, the database hears it at
  most every 15 minutes).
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
  (10 MB), and deletes a bad file. The phone shrinks a picture to 1920 px on its longer side before sending,
  a cropped one to 1440 (`features/media/photo-size.ts`). The server makes a 384 px copy of every profile photo
  (`infrastructure/storage/small-picture.ts`); every list gets that copy, through `UserSummaryService`.
- Signed picture links stay the same for half of `MEDIA_URL_TTL_SECONDS`, and the app caches a picture by its path
  (`lib/media.ts`, every upload has a new random name). Use `mediaSource(url)` for every picture from the server.
- Rate limits: a global limit plus `@Throttle` per write route. Redis storage in production.

## 8. Business rules by module

### Auth, account, profile, friends (Phase 1)

- Email + password. Argon2id. Common passwords refused. `acceptTerms: true` required at registration and time stored.
- Access token 15 minutes; refresh token 60 days, rotating, with reuse detection (10 s grace); at most 20 sessions.
  A used session remembers its successor, so a phone that lost the answer can ask again instead of being signed out.
- Email codes: 15 minutes, 5 attempts, 60 s resend cooldown. Login lockout after 5 attempts for 15 minutes, keyed by
  IP + email. If Redis is down, lockout and revocation checks fail open (logged).
- Onboarding: `POST /me/onboarding/complete` needs date of birth, gender, city and photo, else
  `422 onboarding_incomplete` with `details.missing`. Admin cannot approve a profile never sent for review.
- Age 18 to 100. Birthday and gender are set once; name and gender change only through an admin request. While signing
  up the name can still be corrected (`PATCH /me` with `displayName`), until the profile is sent (`409 name_locked`).
- `GET /cities` carries each city's position, so "Use my current location" picks the nearest one within 120 km on the
  phone; the position itself is not sent.
- Up to 6 photos, exactly one main. Teach and learn: 5 skills each. 3 conversation starters.
- Friend code: 8 characters, shown as `ABCD-EFGH`, valid 3 days from the last time it was copied or shared
  (`POST /me/friend-code/renew`). At most 200 pending requests sent; 30-day cooldown after a decline.
- Account: deactivate (sign-in brings back the state it had: approved or waiting) or delete (personal data erased,
  anonymous shell kept; coming events are cancelled with refunds, circles handed over, unpaid seats given up).
- Other people: `GET /users/:id/plans|posts|comments` list only what the viewer may read, and never anything anonymous.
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
- "Run by" shows only if the creator chose it and there is no block. The same goes for "circles led" on a profile (`ledBy`) and for
  the word "Owner" in the member list.
- Running a circle (`management.service.ts`): owner and admins edit it (never the name), take posts down and remove members;
  the owner names admins. Removed people cannot come back until somebody lets them in again (`circles/[id]/removed`).
  Opening a circle that asked for approval lets everybody in who was waiting.
- **The Lounge** (`modules/lounge`): every city has one circle that everybody is in from the moment they are approved, and it
  is the only one with a group chat. Made and filled by a job (every 10 minutes) and by `settle` on approval and on moving.
  Who leaves is not put back. It rings only for answers, `@` and those who turned alerts on, moves up the chat list now and
  then instead of with every message, and nobody runs it: moderators look after it. An admin may close one by archiving it.
- Invites: members only; each sender invites a given friend to a circle once; non-friends and people already inside
  are skipped silently; at most 50 per call.

### Posts, comments, polls (`modules/posts`)

- Video: one per post, MP4 or MOV, up to 50 MB (`MAX_VIDEO_BYTES`) and one minute (checked on the phone). The phone
  blanks location and device tags before upload; with a video, the post's picture is its poster.
- Media that can appear on an anonymous post or comment (`post-images`, `comment-images`, `post-videos`) has keys
  without the uploader's id (`modules/uploads/owned-key.ts`). Find a post's files through `post_images.key` and
  `posts.videoKey`, not by user folder.
- Post: up to 5,000 characters, optional one picture, optional poll (2 to 6 distinct options of up to 80 characters,
  optionally multiple choice), optional anonymity. Needs text, picture or poll. Either activity feed or one circle
  (members only). `isGlobal` applies to the activity feed only.
- Comment: up to 2,000 characters, optional picture or GIF, optional anonymity. Oldest first.
- A post with a link and no picture gets a card (title, description, site). The server reads the page once, when the
  post is written (`posts/links/`): public addresses only, few redirects, a time and size limit. Never the page's picture.
- Replies: one level deep. `GET /posts/:id/comments` lists the post's own comments, each with `replyCount`;
  `?parentId=` lists the replies to one comment. Answering a reply joins its thread. Removing a comment (by its
  author or a moderator) removes its replies too and lowers the post's count by all of them (`comment-thread.ts`).
  A block hides named replies and their counts; anonymous ones stay.
- Comment likes: `PUT|DELETE /posts/:id/comments/:commentId/like`, idempotent, counter kept in the same transaction
  (`comments.likeCount`, table `comment_likes`). A comment the viewer may not see answers `comment_not_found`.
- Notifications: the person answered gets `post_reply` (or `post_reply_anonymous`); the post author hears once, so
  not twice when the answer was to them.
- Pictures and clips from an event are posts linked to it (`linkedEventId`), so they are in the feed, on the event's
  page and in the circle's gallery, and can be liked, answered and reported. The feed also shows posts of my circles
  and new plans of my city.
- The team can pin one global post; it stays on top of "Global posts" for everybody (admin Posts page, audited).
- Comments live in `modules/comments` and hang from a post or a plan (`comment-target.ts`), with the same rules.
- Activity feed = posts of my city, plus global posts when the switch is on (or when I have no city).
  `latest` = newest first. `recommended` = most liked of the last 30 days, then older ones newest first.
- Circle posts: members read and write; an open circle can be read before joining; a request-to-join circle keeps
  them for members; banned people neither read nor write.
- "New here" badge: author approved within the last 14 days.
- Likes and votes are idempotent; voting replaces your whole choice; an empty list removes it.
- The author can change the words of a post. It then says "Edited" (`posts.editedAt`), and everybody who may read the post can
  read what it said before (`post_versions`, `GET /posts/:id/history`, oldest first).
- Delete is a soft delete (`deletedAt`). When people have commented, the author's post stays for them instead
  (`posts.authorLeftAt`): anonymous, no pictures, no history, nobody's own any more, and the author hears no more of it. After
  30 days housekeeping erases those pictures and earlier words for good (`posts.emptiedAt`). Taken down by a circle's admin or
  by the team, a post goes whole.
- The post author gets a notification for comments (without a name when the comment is anonymous).
- `GET /posts/mine` (`in=feed|circle`) and `GET /posts/liked` feed My content and Your activity.

### Plans and skill exchange (`modules/plans`)

- Activities: `coffee, food, sports, games, walk, custom` (main) and `cinema, work_study, badminton, padel, cricket,
football, gym, book_club` (more). `custom` needs its own words (60).
- Skill exchange: a skill plus `TEACH`, `LEARN` or `PRACTICE`.
- Title 3 to 200; up to 10 friends coming along; up to 10 tagged connections; friends-only (default off, as in the reference);
  first-timers-welcome; day from today to the next 6 days (server tolerates one day either side for time zones);
  area up to 120; optional cover; optional circle.
- Lives 7 days. Nothing runs on a timer: `EXPIRED` is computed when read. Delete = `CANCELLED`.
- Who sees it: the author; for a circle plan, people who can read the circle; for a city plan, everyone in the city,
  or with friends-only the author's connections and tagged people. Friends-only is ignored for circle plans. Anyone
  who may not see it gets `plan_not_found`.
- Joining is a request; the author accepts or declines; a decline stays. Leaving removes a request or membership.
  Only the author and people who are in see the participant list (first 50).
- A tagged friend accepts or declines showing their name. Accepting makes them a participant: they are in the plan
  chat and counted in "in".
- Notifications: tagged people; on a friends-only plan also the author's connections (up to 500); join request to the
  author at most once a day per person; acceptance to the requester.
- The deck (Discover > Plans shows one card at a time): `GET /plans/deck` = my city's plans I may see that are not mine,
  not asked for and not skipped. `PUT /plans/:id/skip` swipes past a plan (idempotent, stored in `plan_skips`);
  `DELETE /plans/skips` brings them back. The page also says `hasSkipped`. Swiping right opens the plan,
  as in the reference; nothing is asked yet.
- Writing under somebody's open plan **is** asking to join it (once; a reply inside a thread is only talk), next to the button
  "Ask to join". `GET /plans/progress`: on how many plans somebody started a conversation this week, by the clock of their
  city. Three earn the Social Starter badge. Discover shows the card until its number has been seen.
  Plans carry `interestedCount` (in or asked), counted with one grouped query per page.
- Everybody who may see a plan can comment on it. A comment is not a request to join.
- What a plan says cannot be changed, because people answered to it (nor can it in the reference). `PATCH /plans/{id}` takes
  another cover, and `isOpen: false` to take no more answers (`plans.closedAt`): joining then gives `plan_closed`, the deck leaves
  the plan out, whoever asked in time can still be let in. The owner's page has all of it in the card and no bar below.
- **Not built:** the weekly "plans to start a conversation on" progress card.

### Events and payments (`modules/events`, `modules/payments`, `admin-payments.*`)

- Emails: every 10 days the upcoming events of a person's city (`event-digest.service.ts`, checked hourly,
  `EMAIL_DIGEST_ENABLED`); the author of a plan hears by email about a join request, once per plan per day
  (`plan-reply-mail.service.ts`). Both follow the switches in Settings and need a verified address.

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
  (paid reverses the ledger entries and frees the seat). An event's money can be paid out 24 hours after it ended; one
  open refund case holds the money of the whole event (`payments/ledger.ts`). A payout account has the bank or
  wallet's name, the holder's name and an encrypted number.
- Reviews have a text, can be read on the event's page and reported. The host's average is kept on the host.
- After the event, confirmed attendees rate the host once; `GET /events/top-hosts` ranks the city's hosts.
- Extras: photo wall after an event (people who went), circle gallery, "ask someone to come" (invite), editing and
  duplicating an event, co-host invites, admin events page (feature or cancel). A refunded person may ask again.
- Refund decisions notify the buyer (`event_refund_approved | rejected | sent`).
- Compliments: for 14 days after an event, people who were there can send each other one of a few fixed kind words
  (`compliments.service.ts`), once per person and event. Everybody reads what they got; Premium also sees from whom.
- Games night (`games-night.service.ts`, `GAMES_NIGHT_ENABLED`): a free event without a host every Thursday evening in each
  city with at least 10 people, for **Tier 1 members only** and with approval, as in the reference. Nobody hosts it, so
  `seat-queue.service.ts` approves: every minute, in the order people asked, until it is full; a seat given back goes to the next.
  The guests decide in the event chat. An admin can cancel one.
- Any event can be for one tier (`events.minTier`); others get `event_other_tier`, and the email with events leaves it out for them.
- **Not built:** a field for the tier in the event form (the reference has none either), payment gateway.

### Chat and push (`modules/chat`, `modules/push`, Phase 4)

- Five kinds: `direct` (between connections, or about a thrift listing), `group` (name up to 60, at most 50 people,
  admins add and remove), `event` (hosts and confirmed seats), `plan` (author and people who are in) and `circle` (only a Lounge).
  `chat-access.service.ts` is the only place that decides who is in which chat: event and plan chats follow the seat or
  plan, so leaving takes the chat away at once. **Other circles have no group chat** (removed by the owner's decision, as in the
  reference; migration 0025): they talk in posts and the voice room. A direct chat closes when blocked or no longer connected.
- Messages: text (4,000), photo, video, GIF, voice note (5 minutes), poll (2 to 6 options), `@all`, reply, delete your own,
  8 fixed reactions, report, read receipts, mute for some hours or until turned on again. Event
  hosts carry a badge (`senderRole`). The unread badge counts no further than 100 per chat.
- Live: WebSocket `/ws`. The first message is `{type:'auth', token}`; then `subscribe`, `unsubscribe`, `typing`.
  `message` and `changed` carry the message itself, so that a chat with a thousand people is not a thousand requests per
  message (the gateway leaves out people who blocked each other); all other events are ids, read over REST. `notice` says that
  something is new behind the bell, so the app asks by itself only every five minutes. `REALTIME_BUS=redis` is needed with more than one API instance.
  The app lets the connection go after 30 seconds in the background, opens a new one in front (`features/chat/live.ts`),
  and waits a random part of the time before it connects again, so a restarted server is not hit by everybody at once.
- Push: `PUSH_PROVIDER=log` (default) or `expo` (`EXPO_ACCESS_TOKEN` optional). Texts per type in English and Arabic
  (`push.templates.ts`), the person's switches are honoured, dead tokens are deleted, and sending never blocks a request.
- Holding a finger on a chat between two people opens Games, Mute and Delete chat. Deleting clears it for me only
  (`conversation_members.clearedAt`, `hidden`); a new message brings the chat back without the old ones.
- GIFs come from Giphy through our server (`modules/gifs`, `GIPHY_API_KEY`). Without a key the app does not offer them.
- Calls between two connections (`voice/calls.service.ts`): ringing, answering, refusing, missed, one line per call in
  the chat. The sound waits for LiveKit, like the voice rooms.

### Games and voice rooms (`modules/games`, `modules/voice`, Phase 7)

- Thirteen games, all in the chat: eleven for two people, Trivia Night and Hot Takes for a group, circle, event or plan
  chat. The rules are plain functions in `games/rules/`, one file per game, listed in `registry.ts`. To add a game: a
  rules file with tests, an entry in the registry and in `GameType`, a board in the app's `features/games/boards/`, a
  picture in `art.tsx` and its texts.
- A challenge is a message of kind `GAME`; the first to accept plays. The person who sent it can take it back. One
  open challenge of a kind per person and chat. In group and event chats 10 a day are free
  (`GAMES_FREE_CHALLENGES_PER_DAY`), Premium has no limit.
- The server keeps the state, checks each move under a row lock and sends each player only what they may see. The live
  signal carries ids; the app reads the game again. Phones compare `version` to skip what they have seen.
- Hangman and Word Tiles take English words (package `word-list`). The quiz has 60 questions, Hot Takes 40 statements,
  both in English and Arabic (`rules/content/`): add more before a launch.
- Leaderboards are per game and country (five best): wins for duels, points for group games. A duel counts only when
  both people moved. The best three places show as a badge on the profile.
- The hourly sweep ends games whose clock ran out unseen, and calls off what nobody came back to.
- Voice room: one per circle, 10 seats, members only, an hour per talk (`voice_over` ends it on the phones; the next to come in
  begins a new one). Whoever has been there longest is shown as the host. In the app it is a page of its own (`circles/[id]/voice`)
  and, made small, a card over every other page (`features/voice/VoiceCard.tsx`). The app says "still here" regularly and a seat is free again after 50
  seconds of silence. Admins can mute somebody or take them out (15 minutes). `VOICE_PROVIDER` is `none` (default, the tab
  says rooms are not open yet), `demo` (no sound, used by the dev stack) or `livekit`.
- **Not built:** the sound itself. Connect it in the app's `features/voice/audio.ts`; the server side is ready
  (`voice-provider.ts`) but has never talked to a real LiveKit server.

### Meet, plans and boosts (`modules/meet`, `admin-meet.*`, Phase 5)

- Deck: people of my city (or travelling to it) with an approved main photo, not blocked, connected or already
  answered; boosted people first (at most 3), then the most recently active. Ages are a 5-year range.
- A right swipe is a like, left a pass. Two likes connect the two people and open their chat.
- Likes in 24 hours: 20 free, 80 with Meet Plus (`MEET_FREE_LIKES_PER_DAY`, `MEET_PLUS_LIKES_PER_DAY`), none with
  Premium. Passes are free.
- "Show me on Meet" off: I can still swipe, and only people I liked can see me.
- Liked you: everyone sees the number; monthly Plus and Premium see who. Profile viewers (past 30 days, profile
  opens only): the number for all, people with any paid plan.
- Premium only: a message without matching (10 a month; it counts as a like, and the chat stays open for both; not to people
  who switched "Messages before a match" off, unless they liked first),
  Travel Mode after one free 24 hours, one 12-hour boost per paid month.
- Boost: 12 hours, audience and age range, results (shown, likes, passes). One runs at a time.
- Distance: kept roughly (about 1 km), only while "Share my distance" is on, and shown only when both share. An
  airplane marks someone travelling or more than 40 km from their city.
- Purchases: the app has no store code yet (`STORE_READY=false`, buttons disabled, prices in
  `features/meet/store.ts`). The stores tell the API through RevenueCat (`POST /billing/webhook/revenuecat`, secret
  `REVENUECAT_WEBHOOK_SECRET`; the route answers 404 without it). Products: `meet_plus_weekly`,
  `meet_plus_monthly`, `meet_premium_monthly`, `profile_boost_12h`. The app must sign RevenueCat in with our user
  id. Admin can grant a plan or boost by email.

### Trust and safety (`modules/trust`, `admin-trust.*`, Phase 6)

- Trust score: members score each other 1 to 5, one score per pair, changeable; 3 new people a day. A host who has
  been reviewed is scored by the people at their events instead (`common/utils/trust.ts`). Nobody sees who gave what.
- Face check (ADR 0008): `POST /me/face-check/start` gives five prompts in a new order and a place for the picture of each;
  the app (`app/face-check.tsx`) takes them in ten seconds and sends the id back. `FaceComparerService` compares them in the
  background with the main photo (`infrastructure/faces`, a worker thread; the limits are in `face-rules.ts`), some 8
  seconds. Same person: tick. No face or a prompt missed: try again. Not sure, switched off (`FACE_CHECKS=people`) or more
  than 20 waiting on one server: the admin panel. A "no" only comes from a person, and after one a person decides the next
  check too. A moderator can take a tick away (`POST /admin/users/:id/unverify`). 5 a day. The pictures are deleted once
  it is decided. Changing the main photo removes the tick.
- Badges (`modules/badges`): kept in `user_badges`: Moderator (given in the admin panel, only a sign: it gives no rights),
  Founding member (the first `FOUNDING_MEMBERS`, 500, who were let in), Social Starter (three plans in a week). Worked out:
  verified member, verified host (tick and has hosted), top-rated host (3 reviews, average 4.5), circle admin, ranking.
- "New here" stands next to a name in posts and chats for two weeks after somebody was let in (`UserSummary.isNew`).
- Moderators warn, mute (1 to 720 hours) and lift a mute; admins set a tier (1 to 3). A muted person reads but cannot
  publish: routes marked `@Publishes()` answer `403 account_muted`. Put it on every new route that publishes.
- A suspended or banned person can appeal from the sign-in screen (email and password again); an admin answers by email.

### Thrift and growth (`modules/thrift, growth, broadcasts, recaps, referrals, small-groups`, Phase 8)

- Thrift: a title, a picture, a price from Rs 300 and a description. A moderator approves each listing; at most 5 of a
  person wait at once. Shown in the seller's city. "Contact the seller" opens a chat the two can use without being
  connected. Marked sold or taken off by the seller. We handle no payment and no delivery, and the app says so.
- Promos: cards the admins write, for one city or all, with a beginning and an end. Campaigns: one notification to many
  people, sent 1,000 at a time in transactions that also store how far it got, so a crash or a second server neither
  skips nor repeats anybody. At most 10,000 people a minute, all campaigns and servers together.
- "Help Gatherly grow": bank details and thanked sponsors, both written by the admins; hidden while empty.
- Weekly recap: made per city every Monday from 9:00 (city time), numbers and ids only. My own part is worked out when I
  open it. People can ask not to be named.
- "Invite one friend": a member of 7 days or more has one code that lets one person in without waiting for a moderator.
- Small groups: people who switched it on are put in a chat of about seven of their age in their city on Thursday
  evening, at most once in 14 days, never with somebody blocked.

### Housekeeping and the word filter (`modules/maintenance, moderation`, Phase 9)

- What somebody deletes disappears at once and is erased for good after 30 days, with its files (`erasure.service.ts`).
  Until then moderators can still see it as proof.
- Used-up sessions, email codes (2 days) and notifications (90 days) are thrown away hourly, in batches.
- Blocked words: the admins' list (starter list in `starter-words.ts`) stops posts, comments, messages, profiles, events,
  plans and listings (`@Publishes()` and `@ChecksWords()` routes). Whole words only; capitals, accents, stretched
  letters and digits used as letters are seen through.
- Who is signed in where: "Log out on every device" in Settings (`POST /auth/logout-all`).
- All timed jobs extend `RepeatingJob` (`common/jobs`): one server at a time, measured, and stopped cleanly.

### Saved (`modules/saved`)

`GET /saved/summary` returns how many bookmarks the person has (the number on the Saved screen).

Bookmarks for `circle`, `plan`, `person`. Saving needs the thing to be visible now; the lists filter visibility
again when read. Idempotent.

### Admin and moderation (`modules/admin`)

- Roles: `SUPER_ADMIN, ADMIN, MODERATOR, FINANCE, SUPPORT`.
- Users: list, detail, approve, request changes, suspend (ADMIN, MODERATOR), ban and restore (ADMIN).
- Circles queue (ADMIN, MODERATOR): approve (optionally as request-to-join), reject with reason, archive.
- Posts (ADMIN, MODERATOR): global posts and the pinned one. Face checks (ADMIN, MODERATOR). Appeals (ADMIN).
- `GET /admin/waiting`: how much waits in each queue the role works on (the overview page).
- Reports (ADMIN, MODERATOR): list with the reported content, resolve, and `POST /admin/reports/:id/take-down`, which
  removes a post, comment or review or cancels a plan, closes every open report on it and writes the audit row in one
  transaction. Other report targets answer `cannot_take_down`.
- Change requests (ADMIN, SUPPORT). Audit log (ADMIN).
- Thrift queue and blocked words (moderators read, ADMIN changes the words). Growth page: promos, campaigns, help page
  (ADMIN). "Delete account" on a member's page, for somebody who asks by mail and cannot open the app (SUPER_ADMIN).
- An admin route without a role refuses everybody (`test/access.e2e-spec.ts` walks through all of them).

## 9. Endpoints (307 operations; `packages/api-client/openapi.json` is authoritative)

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
  `POST /circles/{id}/requests/{userId}`, `POST /circles/{id}/invites`, `PATCH /circles/{id}`,
  `PUT /circles/{id}/members/{userId}/role`, `DELETE /circles/{id}/members/{userId}`, `GET /circles/{id}/removed`,
  `DELETE /circles/{id}/removed/{userId}`
- **posts**: `GET|POST /posts`, `GET /posts/mine|liked`, `POST /posts/image-upload-url|video-upload-url`, `GET|PATCH|DELETE /posts/{id}`, `GET /posts/{id}/history`,
  `PUT|DELETE /posts/{id}/like`, `GET /posts/{id}/likes`, `PUT /posts/{id}/poll-vote`, `GET|POST /posts/{id}/comments`,
  `DELETE /posts/{id}/comments/{commentId}`, `POST /posts/{id}/report`, `POST /posts/{id}/comments/{commentId}/report`
- **plans**: `GET|POST /plans`, `GET /plans/mine|joined|progress`, `POST /plans/cover-upload-url`, `GET|PATCH|DELETE /plans/{id}`,
  `POST /plans/{id}/join`, `DELETE /plans/{id}/participation`, `GET /plans/{id}/requests`,
  `POST /plans/{id}/requests/{userId}`, `POST /plans/{id}/tag`, `POST /plans/{id}/report`
- **meet**: `GET /meet`, `GET /meet/deck|liked-you|viewers|preview|travel/cities`, `POST /meet/swipes|messages|boost`,
  `PUT /meet/travel|location`, `POST /billing/webhook/revenuecat`, admin `GET|POST /admin/subscriptions`
- **trust**: `PUT /users/{id}/trust-score`, `GET|POST /me/face-check`, `POST /me/face-check/start`,
  `POST /auth/appeals`
- **added by the audit**: `POST /me/friend-code/renew`, `GET /users/{id}/plans|posts|comments`,
  `GET|POST /plans/{id}/comments` (with like, delete and report, as on posts), `GET|POST|DELETE /events/{id}/clips`,
  `POST /events/{id}/reviews/{reviewId}/report`, `GET /posts/comments/mine`
- **saved**: `GET /saved/circles|plans|people`, `GET|PUT|DELETE /saved/{circle|plan|person}/{targetId}`
- **notifications**: `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read`,
  `POST /devices`, `DELETE /devices/{id}`
- **reference data** (public, `?lang=en|ar`): `GET /cities|skills|prompts|interests`
- **admin**: `POST /admin/auth/login`, `GET /admin/auth/me`, `POST /admin/auth/2fa/setup|confirm`,
  `GET /admin/users[/{id}]`, `POST /admin/users/{id}/approve|request-changes|suspend|ban|restore`,
  `GET /admin/change-requests`, `PATCH /admin/change-requests/{id}`, `GET /admin/reports`,
  `PATCH /admin/reports/{id}`, `POST /admin/reports/{id}/take-down`, `GET /admin/circles`,
  `PATCH /admin/circles/{id}`, `POST /admin/circles/{id}/archive`, `GET /admin/audit-logs`, `POST /admin/users/{id}/warn|mute|unmute|tier`, `GET /admin/waiting`,
  `GET /admin/face-checks|appeals`, `POST /admin/face-checks/{id}/approve|reject`, `POST /admin/users/{id}/unverify|moderator-badge`, `POST /admin/appeals/{id}/accept|reject`,
  `GET /admin/posts`, `PATCH /admin/posts/{id}/pinned`, `GET /admin/boosts`
- **events, payments, chat, games, voice, calls, thrift, growth**: listed in `docs/API-CONTRACT.md` (also `/saved/events`, `/me/payout-account`,
  `/me/earnings`, `GET /events/areas`, `GET /payments/refundable`, admin `/admin/events|payments|refunds|payouts|payment-instructions`)
- **other**: `GET /health/live|ready`, `GET /meta/app-config`

Search has no endpoint of its own: the app calls `GET /circles` and `GET /plans` with `q` and, for a topic shortcut,
`topic` (`coffee`, `boardGames`, `art`, `sports`).

Notification types: the keys under `notifications.types` in the app's `en.json`; add a push template and an English
and Arabic title with every new one. Each carries `data.route`; the app follows only allow-listed routes.

## 10. Database

Designed for every phase up front (75 tables). Files in `apps/api/prisma/schema/`: `identity` (users, auth,
sessions, profile, friends, blocks, reports, saved items, notifications), `community` (circles, members, invites,
photos, posts, images, likes, comments, polls, votes), `plans`, `events`, `chat`, `meet`, `payments`, `games`,
`trust-market`, `growth-admin` (promos, campaigns, sponsors, recaps, referrals, settings, admin users, audit log). Ids are UUID v7.

| Migration                        | Content                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 0001_init                        | All tables                                                                                                    |
| 0002_integrity_and_search        | Check constraints, partial unique indexes, `pg_trgm`                                                          |
| 0003_phase1_auth_and_social      | Phase 1 auth and social additions                                                                             |
| 0004_onboarding_complete         | `onboardingCompletedAt`, `termsAcceptedAt`                                                                    |
| 0005_circles                     | `reviewNote`, discover and roster indexes, unique circle name per city                                        |
| 0006_feed                        | Partial indexes for latest, global and top feeds                                                              |
| 0007_plans                       | Partial indexes for city plans and circle plans                                                               |
| 0008_comment_likes               | `comment_likes`, `comments.likeCount`, thread indexes                                                         |
| 0009_plan_skips                  | `plan_skips` (plans swiped past in the deck)                                                                  |
| 0010_payment_due                 | `registrations.paymentDueAt`                                                                                  |
| 0011_chat_rooms                  | One chat per circle, event and plan; index for unread counts                                                  |
| 0012_my_comments                 | Index for "my comments"                                                                                       |
| 0013_post_video                  | `posts.videoKey`                                                                                              |
| 0014_event_digest                | `users.eventDigestAt`                                                                                         |
| 0015_meet                        | Deck and like indexes, location, Premium, boost and travel columns                                            |
| 0016_trust_safety                | `trust_ratings`, `appeals`, mute, one waiting face check                                                      |
| 0017_audit_fixes                 | One live receipt and refund, message `clientId`, missing indexes                                              |
| 0018_event_media                 | Event pictures become posts linked to the event                                                               |
| 0019_plan_comments               | A comment belongs to a post or a plan                                                                         |
| 0020_session_successor           | `sessions.replacedById`                                                                                       |
| 0021_pinned_post                 | `posts.pinnedAt`                                                                                              |
| 0022_payout_provider             | Name of the bank or wallet instead of a method                                                                |
| 0023_games_and_voice             | Game sessions, players and statistics; who is in a voice room                                                 |
| 0024_clear_chat                  | `conversation_members.clearedAt`, `hidden`                                                                    |
| 0025_no_circle_chat              | Circles have no group chat any more (their chats are deleted)                                                 |
| 0026_market_and_growth           | Thrift, promos, campaigns, sponsors, recaps, referrals, compliments, calls; videos and GIFs in chat           |
| 0027_lists_at_size               | Indexes found with a database the size of a year; `random_page_cost` for SSDs                                 |
| 0028_link_previews               | `posts.linkPreview`                                                                                           |
| 0029_delete_lookups              | Two indexes that deleting old messages and listings needs                                                     |
| 0030_lounge                      | One Lounge per city, the chat of a circle, who wants to hear it                                               |
| 0031_games_night                 | One games night per city and evening                                                                          |
| 0032_edited_posts                | `posts.editedAt`                                                                                              |
| 0033_hundred_thousand            | Indexes for comments and most liked posts, eight unused ones dropped, room and vacuum settings for hot tables |
| 0034_messages_before_match       | `user_settings.messagesBeforeMatch`                                                                           |
| 0035_post_history_and_open_plans | What posts said before, posts left behind by their author, plans that take no more answers                    |
| 0036_badges                      | `user_badges`: what somebody has earned or was given for good                                                 |
| 0037_face_checks                 | Several pictures per check, who decided it, how different the faces were, what went wrong                     |
| 0038_voice_sessions              | `voice_rooms.startedAt`: when the talk of now began                                                           |
| 0039_small_photos                | `user_photos.smallKey`: the small copy for lists                                                              |

Change the database only with a **new** migration (never edit an applied one), and add a test to
`test/migrations.e2e-spec.ts` when it adds a rule. A test there also refuses a foreign key without an index when it points at
a table whose rows get deleted. Production applies them with `pnpm --filter @gatherly/api db:deploy`.

## 11. Mobile app

### Navigation and state

- `app/_layout.tsx` decides the area from the sign-in state (`features/auth/auth-gate.ts`): `auth`, `onboarding`,
  `pending`, `app`. Every route is registered there inside `Stack.Protected`; a new screen must be added to it.
- Tabs: Home, Discover, Meet (raised middle button), Chat, Profile. Meet is live (Phase 5).
- Tokens in secure storage; one refresh at a time (`session-manager.ts`). Call the API with
  `request(() => api.GET('/v1/...'))` (`lib/api.ts`), which throws `ApiError` with a stable `code`.
- The person signed in is stored with the session: the app opens with it and asks `/v1/me` on the side.
- Server state is React Query, imported from `@/lib/query` (lint refuses the library's own hooks): only the page in front refreshes
  when the app comes back. Lists use `pagedQuery` + `flattenPages` (`lib/paging.ts`) and `FlatList`.
- Local preferences (`lib/prefs.ts`): language, dark mode, global posts switch, dismissed explore card.
- All text in `i18n/locales/en.json` and `ar.json`. `i18n/keys.spec.ts` scans the source for missing keys (dynamic
  keys are listed in it); `language.spec.ts` checks English and Arabic have the same keys (plural suffixes aside).
- Styles use `theme/tokens.ts` only (light: background `#FAF7F2`, primary `#6B4FD8`, radius 24 cards, pill buttons).

### Screens

| Route                                                                                                         | What it does                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `verify`                                                                                                      | Face check: start, waiting, turned down; change photo, help and account options                                                                                                |
| `face-check`                                                                                                  | The camera with its prompts, what happens with the pictures                                                                                                                    |
| `users/[id]`, `users/[id]/activity`                                                                           | Somebody's profile with plans, badges and trust score; their posts and comments                                                                                                |
| `posts/[id]/clip`                                                                                             | One clip on the whole screen                                                                                                                                                   |
| `(auth)/welcome, sign-in, sign-up, forgot-password, reset-password`, `verify-email`, `onboarding`, `pending`  | Two-step sign-up, five-step onboarding, waiting for approval                                                                                                                   |
| `(tabs)/index` (Home)                                                                                         | Greeting and bell, "Quiet week with your friends" card (opens a friends plan), dismissable explore card, Recommended/Latest, Global posts switch, feed, "+" button             |
| `thrift/sell`, `thrift/mine`, `thrift/[id]`                                                                   | Selling, my listings, one listing with the safety note                                                                                                                         |
| `promos`, `recap`, `support`                                                                                  | Offers; the week in my city; helping with advertising                                                                                                                          |
| `calls/[id]`                                                                                                  | A call: ringing, talking, over                                                                                                                                                 |
| `compliments`, `events/[id]/compliments`                                                                      | Kind words I got; sending them after an event                                                                                                                                  |
| `(tabs)/discover`                                                                                             | Underline tabs Plans, Events, Circles, Thrift (opens on Plans; `?tab=` picks one).                                                                                             |
| `(tabs)/profile`, `profile/*`, `settings/*`, `connections/*`, `users/[id]`, `notifications`                   | Phase 1 screens. Profile links to My posts; Settings has "Activity and content" (activity, my content, saved)                                                                  |
| `circles/new`, `circles/mine`, `circles/[id]`, `circles/[id]/invite, requests, edit, members, removed, voice` | Three-step create; circle page with Posts, Events, Voice room, About (the Posts page is one long list); invite friends; requests, editing, roles and removed people for admins |
| `posts/new`, `posts/[id]`, `posts/[id]/likes`                                                                 | Composer; post with comments; who liked                                                                                                                                        |
| `plans/new`, `plans/[id]`, `plans/[id]/requests`                                                              | Three-step wizard (activity or skill exchange, details, preview); plan page; join requests                                                                                     |
| `search`                                                                                                      | Own city, plans and circles, topic shortcuts Coffee, Board games, Art, Sports                                                                                                  |
| `saved`                                                                                                       | All (newest of each), circles, plans, people                                                                                                                                   |
| `my-content`                                                                                                  | Plans, circle posts, feed posts (anonymous too)                                                                                                                                |
| `activity`                                                                                                    | My circles, liked posts, plans I asked to join or am in                                                                                                                        |
| `(tabs)/chat`, `chats/new`, `chats/new-group`, `chats/[id]`, `chats/[id]/info`                                | People, Groups and Events lists; a conversation; its details, mute and members                                                                                                 |
| `games/[id]`                                                                                                  | A game: waiting, lobby, the board, the result                                                                                                                                  |
| `(tabs)/meet`, `meet/liked`, `meet/plans                                                                      | plus                                                                                                                                                                           | premium | boost | viewers | preview` | Card deck, Liked you, plan pages, Boost me, profile viewers, preview of my card |
| `events/new`, `events/[id]/*`, `tickets`, `payout-account`                                                    | Event wizard, event page (guest list, edit, pay, refund), tickets (All, Plans, Events), payout account                                                                         |

The "+" menu (`components/CreateButton.tsx`): Plan, Community, Post, Event and Sell something.

Feature folders: `auth, calls, chat, circles, comments, compliments, events, friends, games, gifs, growth, home, media, meet,
notifications, onboarding, plans, posts, profile, recap, reports, saved, settings, thrift, trust, voice`.
Shared pieces worth reusing: `PagedList`, `LinkedText` (links one can tap), `tabs.tsx` (the tab bar for pages above the tabs), `lib/say.ts` (instead of `Alert`, which Android cuts off), `ListStatus` (loading, failed, empty), `ui/AppModal` (use it instead of
`Modal`), `ui/ActionSheet`, `ui/ConfirmDialog` (instead of the system alert), `ui/Dialog` (any centred card), `CrashGuard`, `lib/support.ts`, `WizardFrame`, `FormScreen`, `ui/*`, `ui/ZoomableImage`,
`features/reports/ReportSheet`, `features/saved/SaveButton`, `features/profile/upload.ts` (`sendToStorage`).

## 12. Admin panel

Next.js, port 3001. The admin token is an `httpOnly`, `SameSite=Strict` cookie; changes are server actions in
`lib/actions/`; role checks happen in the API. Pages: overview, users, user detail, change requests, **circles**
(review queue, approve, reject, archive), **events** (feature, cancel), **posts** (pin), **face checks**, **appeals**, **Meet plans** (grant and list), **payments** (receipts, refunds, payouts,
"Where buyers pay"), **thrift**, **growth** (promos, campaigns, help page), **blocked words**, reports (shows the content, **Take it down**), audit log, login, 2FA setup. Every route folder under `(dashboard)` needs its own `loading.tsx`
(`export { PageLoading as default } from '@/components/ui';`): one shared file does not cover navigation in
Next.js 16.

## 13. Tests, review and docs

| Suite                                                    | Count on 2026-12-24 |
| -------------------------------------------------------- | ------------------- |
| API e2e (30 files, real HTTP, real migrations on PGlite) | 457                 |
| API unit                                                 | 263                 |
| Mobile unit                                              | 249                 |
| Admin / api-client                                       | 3 / 10              |

`test/spike.e2e-spec.ts` sends 500 seat requests at once for 100 seats. PGlite has one connection, so it proves no
overselling and no errors, not timing: that needs the staging load test in `docs/SCALABILITY.md`. It and `live-load` run
one at a time after the other files (`vitest.config.e2e.ts`). In the tests a request waits up to a minute for the one
connection (`DATABASE_WAIT_MS`), so a slow computer does not fail them; in production it is five seconds, and then the
answer is `503 busy`. When many files fail with "Hook timed out", run them with `--maxWorkers=3`.
`test/live-load.e2e-spec.ts` opens 1,000 sockets, so the e2e run needs a few hundred MB of free memory.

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

A real phone and iOS. Push delivery. Right-to-left in a real build. The face check with a real face and a real camera.

### C. Then

1. Protect `main` on GitHub (Settings, Rules: no force pushes, no deletion), so that it cannot be overwritten again.
2. Staging (section 16), then `docs/RUNBOOK.md` walked through for real: a restore, a load test with 100,000 people in the database.
3. A development build on a real Android phone and an iPhone: push, sound, right-to-left, the camera.
4. The stores: `docs/STORE-SUBMISSION.md`.
5. Decisions for the owner: the name.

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

**Not yet seen on a device:** payouts (needs a finished paid event), push delivery, a real phone, iOS.

### Seen working on the emulator on 2026-12-22 (second pass)

Publishing a paid event; sending a receipt, the admin rejecting it and sending it again, then verifying it; asking for
a refund through to "sent"; the guest list; pictures on a post and a comment; reporting a comment; the share sheet; a
plan inside a circle; tagging a friend and accepting; circle and event invite lists; duplicating an event; adding a
picture to an ended event; rating a host; reported pictures and video on the admin Reports page; the main screens in
dark mode and in Arabic.

### Seen working on the emulator on 2026-12-22 (Phase 5)

The card and its lower half, Travel Mode (free day, another city, back home), preferences, Liked you (locked and
paid), the three plan pages, a Premium message opening its chat, starting a boost, profile viewers (locked and
paid), preview, a swipe and a match. Premium was given with the admin grant. **Not yet seen:** a real purchase,
distance with location on, Arabic on these screens, the message sheet above a full on-screen keyboard.

After the second comparison with the reference (same day) the rebuilt Travel Mode sheet, the plan pages, Boost me,
profile viewers, preview, the likes card in notifications and the Payments group in settings were seen again. The
smaller swipe hint was not: it shows only before the first swipe. What was compared is listed in
`docs/REFERENCE-GAPS.md`.

### Seen working on the emulator on 2026-12-22 and 23 (Phase 6 and the audit)

The score, its explanation and rating somebody; the verify screen; warning, muting, a tier; an appeal; the whole
sign-up from the welcome screen to the waiting page with a new account; correcting the name; the birthday wheels;
choosing a city; the plan page with comments; the event page with reviews and clips; the create event page down to
the host agreement; other people's profiles; Add friends (copy, share, find by code); edit profile; settings; Arabic
on a few of these. Admin in a browser: overview, posts, reports (a review and a plan comment, one taken down), face
checks, payments, and the phone layout.

**Not yet seen on a device:** "Use my current location" finding a city (only the failure was seen, the rest is unit
tested), copying a finished event, the page after a crash, "Turn on notifications" on the waiting page, a real phone, iOS.

### Seen working on the emulator on 2026-12-23 (Phase 7)

The game sheet, leaderboards, challenge cards, waiting and taking back, every board, results; the hold menu in the chat
list, deleting a chat and getting it back; the voice room: joining, muting, leaving, an admin muting somebody and taking
them out. **Not yet seen on a device:** the message somebody gets when they are taken out of a room, any sound.

### Seen working on the emulator on 2026-12-23 (Phases 8 and 9 and the last audit)

Selling something, the moderator's queue, the listing, contacting the seller; promos, the recap, the help page, the
invite code; a call without sound; compliments; the notifications page, the circles tab, the composer and the chat list
after they were rebuilt; a link card under a post; a circle with 40 posts scrolled to the end; a message that arrived
while the app was in the background for half a minute. In a browser: every admin page, saving the blocked words, the
"Delete account" card, the phone layout.

### Seen working on the emulator on 2026-12-24

The Lounge and its chat, the games night on Home, in Discover and on its page, "Your activity", editing a circle and saving it,
roles and removed people, editing a post and a plan, "Log out on every device", the photo idea, the bell counting up while
Home is open, "Messages before a match" in Settings and a Meet card without its message button. Compared side by side with
the reference: Home, Settings from top to bottom, "Your activity", the event without a host.

Later that day, next to pictures of the reference with a post and a plan of our own: the options, the edit dialog, the history and
the deletion of a post; the owner's page of a plan (another picture, closing and opening it, the guests, the chat, deleting it);
"My plans" and "My posts" with and without content; asking for a ticket to the games night and being let in within a minute.

On 2026-12-24 as well: the card "plans this week" from 0 to 3 with the badge and its notification, the hint under the deck, a comment
that asks to join, badges on both kinds of profile, "New here" in the Lounge, and the face check from the first screen to "we
could not see your face" (the emulator's camera shows a drawn house), in light, dark and Arabic. With the sample faces of the library,
sent to the same server by a script: the same person got the tick, a picture that never turned was asked again, somebody else
went to the admin panel, where the pictures and the difference were seen. **Not yet seen:** a real face on a real phone.

The last pass of that day: the three steps of a new circle and the page after sending it, the voice room and its card over Home, Chat, a
form and a conversation, a profile with circles led, editing a circle, uploading a photo and making it the main one (the feed then
sent the 384 px copy, 1.7 KB instead of 12.9), all in light, the new pages in dark and in Arabic as well.

### Emulator tips

- Start Expo **without** `CI=1`, or file changes are not picked up. If Expo Go says "Failed to download remote
  update", reopen `exp://127.0.0.1:8081` once the first bundle has finished.

- An upload that fails with "Cannot reach the server": look whether the emulator just changed from Wi-Fi to 5G, and try again. After
  `am force-stop` wait a second before opening the app. Without internet, start the emulator with `-dns-server 1.1.1.1,8.8.8.8`.
- Expo Go's floating "Tools" button covers the top right bell: drag it aside.
- After restarting the dev stack, sign in again. Cities and skills are HTTP-cached for an hour, so old ids cause
  `unknown_skill`: run `adb shell pm trim-caches 100000M` and reopen the app.
- The first load on `swiftshader_indirect` is slow and may show "System UI isn't responding": choose Wait.
- The dev stack seeds four Meet people (`src/dev/demo-meet.ts`), two of whom like the demo member.
- The dev stack puts the computer's Wi-Fi address into upload and picture links, so a real phone can use them. If
  uploads hang on the emulator, or the network has changed, start it with `DEV_PUBLIC_URL=http://10.0.2.2:3000`.
- In Expo Go, Arabic mirrors the layout after a restart, but `I18nManager.isRTL` stays false: arrows and the text in fields keep
  pointing the wrong way there. Check right-to-left in a development build.

## 15. Known gaps, limits and open decisions

- Reference lists are cached for an hour on phones (`Cache-Control: max-age=3600`); only onboarding recovers from a
  stale id.
- Push and digest are sent by the API process itself; a crash in the middle loses the rest (a queue comes later).
- GIFs appear once `GIPHY_API_KEY` is set.
- The name of a circle cannot be changed after approval; an admin of the panel would have to do it in the database.
- Voice rooms and calls have no sound yet (see "Games and voice rooms").
- Share sends text only (no deep links yet).
- Push is built (server and app) but never delivered to a phone: it needs an EAS project id in `app.json`
  (`extra.eas.projectId`), a Firebase project and a development build. Without the id the app does not ask for
  permission.
- Uploads that are never used stay in storage.
- Meet purchases cannot be made yet: they need the store accounts, RevenueCat and the store SDK in a development
  build. Links to the terms, the guidelines and the privacy policy appear once `EXPO_PUBLIC_SITE_URL` is set (`site/` is
  ready but needs a domain, the company's details and a lawyer); the stores require them before selling a subscription.
- Help and support in Settings stays hidden until `EXPO_PUBLIC_SUPPORT_EMAIL` is set. No Apple sign-in yet.
- Arabic strings are a first draft; an Arabic font is not chosen; dark colours are a first pass.
- No CAPTCHA, no admin password reset (re-run `admin:create`), no re-encoding of uploaded files and no moderation of
  pictures by a computer. Only profile photos have a small copy; covers and post pictures do not.
- The app icon and splash are still Expo's samples (`assets/images`) and need own artwork before any store build. The
  mark on the welcome screen (`components/Brand.tsx`) is our own placeholder.
- A crash is caught by `components/CrashGuard.tsx` but reported nowhere yet; a crash reporter plugs in there.
- Open decision: final name. To be confirmed by the owner: manual payments (ADR 0005), chat built in house (ADR 0006)
  and LiveKit for voice (ADR 0007).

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
| Expo project id (`eas init`) and a support email address                     | push registration; Settings > Help and support                                        |
| Payment gateway (Safepay, JazzCash, Easypaisa)                               | automatic ticket payments (manual works today)                                        |
| RevenueCat account, store products, Terms and Privacy pages                  | Meet Plus, Premium and boosts                                                         |
| Giphy key; LiveKit project (URL, API key, API secret)                        | GIFs; sound in voice rooms                                                            |

PostgreSQL and Redis can start as Docker containers on the same server if budget is tight. Keep both private.

The table is what staging needs. For 100,000 people a day: 6 to 8 API instances of 1 vCPU and 1.5 GB (1 GB with `FACE_CHECKS=people`) behind a load balancer
(autoscaling up to 12), PostgreSQL with 4 vCPU and 16 GB, Redis with 1.5 GB, a CDN for pictures
(`docs/SCALABILITY.md`, section 4).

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
| 2026-12-22       | Phase 3 extras, Phase 4 chat and push, reference matching, full test pass and optimizations                                                          |
| 2026-12-22       | Phase 5: Meet, Plus, Premium, Travel Mode, boost, matched to the reference                                                                           |
| 2026-12-22       | Phase 6: trust score, face check, badges, warnings, mute, tiers, appeals                                                                             |
| 2026-12-23       | Audit of Phases 0 to 6 and a second full comparison with the reference                                                                               |
| 2026-12-22       | Screen-by-screen match with the reference, video posts, event and plan emails, push registration                                                     |
| 2026-12-23       | Phase 7: thirteen games, leaderboards, voice rooms (without sound), delete chat                                                                      |
| 2026-12-23       | Phases 8 and 9, circles without a chat, the third comparison with the reference, the audit of the whole product                                      |
| 2026-12-24       | The Lounge, games night, running circles, editing, and the work for 100,000 people                                                                   |
| 2026-12-24       | The games night for Tier 1, post history, and the owner's side of posts and plans matched to the reference                                           |
| 2026-12-24       | The weekly plans card, the missing badges, "New here" in chats and the automatic face check                                                          |
| 2026-12-24       | Creating a circle and the voice room matched to the reference, circles led on a profile, and an audit of the app for speed and traffic               |
