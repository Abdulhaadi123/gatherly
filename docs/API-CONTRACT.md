# API contract (planned endpoints)

The live contract is generated from code: run `pnpm gen:api`, then read
`packages/api-client/openapi.json` or open `/docs` on a running API. This page is the **plan**: which
endpoints exist per phase, so mobile, admin and backend can work in parallel.

Conventions: base path `/v1`, JSON, `Authorization: Bearer` except where noted, cursor pagination
(`?cursor=&limit=`) on every list, errors as `{ "error": { "code", "message", "requestId" } }`.
Writes that spend a seat or money take an `Idempotency-Key` header.

## Phase 0 (built)

| Method | Path                  | Auth | Purpose                                     |
| ------ | --------------------- | ---- | ------------------------------------------- |
| GET    | `/health/live`        | no   | Process is up (never touches dependencies)  |
| GET    | `/health/ready`       | no   | Database and Redis answer                   |
| GET    | `/v1/meta/app-config` | no   | Minimum app version, languages, server time |

## Phase 1: identity, profile, settings (built, 67 operations; the generated contract is the source of truth)

| Area           | Endpoints                                                                                                                                                                                                                                                                                                                  |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth           | `POST /auth/email/register`, `/auth/email/login`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/auth/email/verify`, `/auth/email/resend`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/password/change`, `GET /auth/methods`                                                                           |
| Account        | `POST /me/deactivate`, `POST /me/delete-account`                                                                                                                                                                                                                                                                           |
| Profile        | `GET /me`, `PATCH /me`, `POST /me/onboarding/complete` (send the profile for review), `PUT /me/skills`, `PUT /me/interests`, `PUT /me/prompts`                                                                                                                                                                             |
| Photos         | `POST /me/photos/upload-url`, `POST /me/photos`, `PATCH /me/photos/:id` (make main), `DELETE /me/photos/:id`                                                                                                                                                                                                               |
| Settings       | `GET/PATCH /me/settings`, `POST/GET /me/change-requests` (name, gender)                                                                                                                                                                                                                                                    |
| Reference data | `GET /cities`, `/skills`, `/prompts`, `/interests` (public, cacheable, `?lang=en\|ar`)                                                                                                                                                                                                                                     |
| Other people   | `GET /users/:id`, `PUT/DELETE /users/:id/block`, `GET /me/blocked`, `POST /users/:id/report`                                                                                                                                                                                                                               |
| Friends        | `POST /me/friend-code`, `POST /friends/lookup`, `POST/GET /connections`, `GET /connections/requests`, `GET /connections/sent`, `POST /connections/:id/respond`, `DELETE /connections/:id`                                                                                                                                  |
| Notifications  | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read`, `POST /devices`, `DELETE /devices/:id`                                                                                                                                                                                                |
| Admin          | `POST /admin/auth/login`, `GET /admin/auth/me`, `POST /admin/auth/2fa/setup`, `POST /admin/auth/2fa/confirm`, `GET /admin/users`, `GET /admin/users/:id`, `POST /admin/users/:id/approve\|request-changes\|suspend\|ban\|restore`, `GET/PATCH /admin/change-requests`, `GET/PATCH /admin/reports`, `GET /admin/audit-logs` |

Sign-up and review rules (Phase 1):

- `POST /auth/email/register` needs `acceptTerms: true` (the "I agree" box); the server stores when it was accepted.
- `POST /me/onboarding/complete` answers `422 onboarding_incomplete` with `details.missing` (any of `dateOfBirth`, `gender`, `city`, `photo`) until all four exist,
  then marks the profile as sent for review. Calling it again changes nothing. `GET /me` and the sign-in response carry `onboardingCompleted`.
- `POST /admin/users/:id/approve` answers `409 onboarding_incomplete` for a profile that was never sent for review.

Paused: `POST /auth/google` (Google sign-in). Pending-approval accounts may call auth, `/me*`, photos, settings, notifications
and devices only; everything else answers `403 profile_pending_approval`.

## Phase 2: circles, plans, feed, search (built)

| Area    | Endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Circles | `GET/POST /circles`, `GET /circles/mine`, `POST /circles/cover-upload-url`, `GET /circles/:id`, `POST /circles/:id/join`, `DELETE /circles/:id/membership`, `GET /circles/:id/members`, `GET /circles/:id/requests`, `POST /circles/:id/requests/:userId`, `GET /circles/:id/invitable`, `POST /circles/:id/invites`                                                                                                                                       |
| Posts   | `GET/POST /posts`, `GET /posts/mine` (`?in=feed` or `circle`), `GET /posts/liked`, `POST /posts/image-upload-url`, `GET/DELETE /posts/:id`, `PUT/DELETE /posts/:id/like`, `GET /posts/:id/likes`, `PUT /posts/:id/poll-vote`, `GET/POST /posts/:id/comments` (`?parentId=` for replies), `PUT/DELETE /posts/:id/comments/:commentId/like`, `DELETE /posts/:id/comments/:commentId`, `POST /posts/:id/report`, `POST /posts/:id/comments/:commentId/report` |
| Plans   | `GET/POST /plans`, `GET /plans/mine`, `GET /plans/joined`, `GET /plans/deck`, `PUT /plans/:id/skip`, `DELETE /plans/skips`, `POST /plans/cover-upload-url`, `GET/DELETE /plans/:id`, `POST /plans/:id/join`, `DELETE /plans/:id/participation`, `GET /plans/:id/requests`, `POST /plans/:id/requests/:userId`, `POST /plans/:id/tag`, `POST /plans/:id/report`                                                                                             |
| Saved   | `GET /saved/summary`, `GET /saved/circles`, `/saved/plans`, `/saved/people`, `GET/PUT/DELETE /saved/:kind/:targetId`                                                                                                                                                                                                                                                                                                                                       |
| Admin   | `GET /admin/circles`, `PATCH /admin/circles/:id`, `POST /admin/circles/:id/archive`, `POST /admin/reports/:id/take-down`                                                                                                                                                                                                                                                                                                                                   |

Search has no endpoint of its own: `GET /circles` and `GET /plans` take `q` (part of a name) and `topic`
(`coffee`, `boardGames`, `art`, `sports`: the search shortcuts). Features of the circle photo gallery arrive with events.

## Phase 3: events, tickets, payments

| Area     | Endpoints                                                                                                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Events   | `GET /events` (city, category, upcoming/past), `POST /events`, `POST /events/:id/duplicate`, `GET /events/:id`, `PATCH /events/:id`, `POST /events/:id/cancel`, `GET /events/top-hosts` |
| Co-hosts | `POST /events/:id/co-hosts`, `PATCH /events/:id/co-hosts/:userId`                                                                                                                       |
| Tickets  | `POST /events/:id/registrations` (idempotent), `GET /registrations` (Going/Hosting/Past), `PATCH /registrations/:id` (approve, decline, cancel), `GET /events/:id/registrations` (host) |
| Payments | `POST /registrations/:id/payment` (proof or gateway), `GET /payments/:id`, `POST /payments/webhook/:provider`                                                                           |
| Payout   | `PUT /me/payout-account`, `GET /me/earnings`, `GET /me/payouts`                                                                                                                         |
| Refunds  | `POST /payments/:id/refund-request`                                                                                                                                                     |
| After    | `GET/POST /events/:id/photos`, `POST /events/:id/review`                                                                                                                                |
| Admin    | `GET/PATCH /admin/payments`, `GET/PATCH /admin/refunds`, `GET/POST /admin/payouts`, `PATCH /admin/events/:id/featured`, `POST /admin/events/hostless`                                   |

## Phase 4: chat and notifications

REST: `GET /conversations`, `POST /conversations` (direct or group), `GET /conversations/:id/messages` (keyset),
`POST /conversations/:id/messages`, `PUT /conversations/:id/read`, `POST /messages/:id/reactions`,
`POST /conversations/:id/mute`, `POST /uploads/sign` (photo, voice).
WebSocket `/ws`: `message.new`, `message.read`, `typing`, `presence`, `reaction`, `poll.vote`.

## Phase 5 to 8 (outline)

- **Meet**: `GET /meet/deck`, `POST /meet/swipes`, `GET /meet/liked-you`, `GET /meet/matches`, `GET /me/profile-viewers`, `PATCH /me/meet-preferences`
- **Billing**: `POST /billing/subscriptions/sync`, `POST /billing/webhook/revenuecat`, `POST /meet/boosts`
- **Trust**: `POST /me/face-check`, admin `GET/PATCH /admin/face-checks`
- **Voice and games**: `POST /communities/:id/voice-room/token`, `POST /conversations/:id/games`, `POST /games/:id/accept|cancel|move`, `GET /games/:type/leaderboard`
- **Thrift**: `GET/POST /thrift`, `GET /me/listings`
- **Growth**: `GET /me/weekly-recap`, `GET /promos`, admin campaigns
