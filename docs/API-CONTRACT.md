# API contract (planned endpoints)

The live contract is generated from code: run `pnpm gen:api`, then read
`packages/api-client/openapi.json` or open `/docs` on a running API. This page is the **plan**: which
endpoints exist per phase, so mobile, admin and backend can work in parallel.

Conventions: base path `/v1`, JSON, `Authorization: Bearer` except where noted, cursor pagination
(`?cursor=&limit=`) on every list, errors as `{ "error": { "code", "message", "requestId" } }`.
Writes that spend a seat or money can be repeated safely: unique rows decide, there is no `Idempotency-Key` header.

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
| Plans   | `GET/POST /plans`, `GET /plans/mine`, `GET /plans/joined`, `GET /plans/deck`, `GET /plans/progress`, `PUT /plans/:id/skip`, `DELETE /plans/skips`, `POST /plans/cover-upload-url`, `GET/DELETE /plans/:id`, `POST /plans/:id/join`, `DELETE /plans/:id/participation`, `GET /plans/:id/requests`, `POST /plans/:id/requests/:userId`, `POST /plans/:id/tag`, `POST /plans/:id/report`                                                                      |
| Saved   | `GET /saved/summary`, `GET /saved/circles`, `/saved/plans`, `/saved/people`, `GET/PUT/DELETE /saved/:kind/:targetId`                                                                                                                                                                                                                                                                                                                                       |
| Admin   | `GET /admin/circles`, `PATCH /admin/circles/:id`, `POST /admin/circles/:id/archive`, `POST /admin/reports/:id/take-down`                                                                                                                                                                                                                                                                                                                                   |

Search has no endpoint of its own: `GET /circles` and `GET /plans` take `q` (part of a name) and `topic`
(`coffee`, `boardGames`, `art`, `sports`: the search shortcuts). Features of the circle photo gallery arrive with events.

## Phase 3: events, tickets, payments (built)

| Area     | Endpoints                                                                                                                                                                                                                                                       |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Events   | `GET/POST /events`, `GET /events/hosting`, `GET /events/top-hosts`, `POST /events/cover-upload-url`, `GET/PATCH/DELETE /events/:id`, `POST /events/:id/co-host`, `POST /events/:id/report`                                                                      |
| Seats    | `POST/DELETE /events/:id/registration`, `GET /events/:id/attendees`, `POST /events/:id/attendees/:registrationId`                                                                                                                                               |
| Reviews  | `GET /events/:id/reviews`, `POST /events/:id/review`                                                                                                                                                                                                            |
| Payments | `GET /payments/instructions`, `POST /payments/proof-upload-url`, `POST /events/:id/payment`, `POST /events/:id/refund`                                                                                                                                          |
| Host     | `GET/PUT /me/payout-account`, `GET /me/earnings`                                                                                                                                                                                                                |
| Saved    | `GET /saved/events`, `PUT/DELETE /saved/event/:id`                                                                                                                                                                                                              |
| Admin    | `GET /admin/payments`, `POST /admin/payments/:id/verify\|reject`, `GET /admin/refunds`, `POST /admin/refunds/:id/approve\|reject\|paid`, `GET /admin/payouts/due`, `POST /admin/payouts`, `PATCH /admin/events/:id/featured`, `PUT /admin/payment-instructions` |

Registration is idempotent by nature (one row per person per event), so it takes no `Idempotency-Key`; sending a
receipt again while one is being checked returns the first.

## Phase 4: chat and notifications (built)

| Area     | Endpoints                                                                                                                                 |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Lists    | `GET /chats?tab=people\|circles\|events`, `GET /chats/unread-count`, `POST /chats/open`, `POST /chats/groups`                             |
| Chat     | `GET/PATCH /chats/:chatId`, `GET/POST /chats/:chatId/members`, `DELETE /chats/:chatId/members/:userId`, `PUT /chats/:chatId/mute\|read`   |
| Messages | `GET/POST /chats/:chatId/messages` (keyset), `GET/DELETE .../messages/:messageId`, `PUT .../reactions`, `PUT .../vote`, `POST .../report` |
| Delete   | `DELETE /chats/:chatId` (clears a direct chat for me only)                                                                                |
| Uploads  | `POST /chats/media-upload-url` (photo, voice)                                                                                             |

WebSocket `/ws`: send `auth`, `subscribe`, `unsubscribe`, `typing`; receive `ready`, `subscribed`, `message`, `changed`, `typing`,
`read`, `inbox`, `notice` (something new behind the bell). `message` and `changed` carry the whole message as anybody in the chat
sees it, so that a busy chat is not a request per person and message; everything else is ids, read over REST.

## Phases 5 and 6: Meet, billing, trust and safety (built)

| Area    | Endpoints                                                                                                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Meet    | `GET /meet`, `GET /meet/deck`, `/meet/liked-you`, `/meet/viewers`, `/meet/preview`, `/meet/travel/cities`, `POST /meet/swipes`, `/meet/messages`, `/meet/boost`, `PUT /meet/travel`, `/meet/location`                                                              |
| Billing | `POST /billing/webhook/revenuecat`, admin `GET/POST /admin/subscriptions`, `GET /admin/boosts`                                                                                                                                                                     |
| Trust   | `PUT /users/:id/trust-score`, `GET/POST /me/face-check`, `POST /me/face-check/start`, `POST /auth/appeals`                                                                                                                                                         |
| Admin   | `POST /admin/users/:id/warn\|mute\|unmute\|tier\|moderator-badge`, `GET /admin/face-checks`, `POST /admin/face-checks/:id/approve\|reject`, `POST /admin/users/:id/unverify`, `GET /admin/appeals`, `POST /admin/appeals/:id/accept\|reject`, `GET /admin/waiting` |

Added by the audit of Phases 0 to 6:

| Area         | Endpoints                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Friends      | `POST /me/friend-code/renew`                                                                                      |
| Other people | `GET /users/:id/plans`, `/users/:id/posts`, `/users/:id/comments`                                                 |
| Plans        | `GET/POST /plans/:id/comments`, `DELETE /plans/:id/comments/:commentId`, `PUT/DELETE .../like`, `POST .../report` |
| Events       | `GET/POST /events/:id/clips`, `DELETE /events/:id/clips/:clipId`, `POST /events/:id/reviews/:reviewId/report`     |
| Admin        | `GET /admin/posts`, `PATCH /admin/posts/:id/pinned`                                                               |

`PATCH /me` takes `displayName` until the profile is sent for review (then `409 name_locked`); `GET /cities` returns
`latitude` and `longitude`; a payout account has a free-text `provider` (the bank or wallet).

## Phase 7: games and voice rooms (built)

| Area      | Endpoints                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| Challenge | `POST /chats/:chatId/games` (`{type, clock?}`, answers with the card), `GET /chats/:chatId/games/current`   |
| Game      | `GET /games/:gameId`, `POST /games/:gameId/join\|start\|moves\|resign`, `DELETE /games/:gameId` (take back) |
| Boards    | `GET /games/leaderboard?type=`                                                                              |
| Voice     | `GET /circles/:circleId/voice`, `POST .../join`, `PUT .../me` (still here, muted), `DELETE .../me`          |
| Admins    | `POST /circles/:circleId/voice/participants/:userId/mute`, `DELETE .../participants/:userId`                |

A move is `{move: {game, ...}}`; what goes in it depends on the game (`rules/registry.ts`). Every answer carries `version`.
Refused moves are `game_...` codes, which the app translates.

A talk in a voice room lasts an hour. The room says `secondsLeft` (null while it is empty) and `isHost` for whoever has been there
longest. "Still here" after the hour is answered with `409 voice_over`; the next person to come in begins a new talk.

`GET /users/:id` has `leads`: the circles somebody runs. Those where they chose not to be named are left out, and the member
list of such a circle does not call them its owner either.

## Phase 8: thrift, growth and the rest of chat (built)

| Area        | Endpoints                                                                                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thrift      | `GET/POST /thrift`, `GET /thrift/mine`, `POST /thrift/photo-upload-url`, `GET/DELETE /thrift/:listingId`, `POST /thrift/:listingId/sold`, `/contact`, `/report` |
| Growth      | `GET /promos`, `GET /support`, `GET /recaps/latest`, `GET /me/referral`                                                                                         |
| GIFs        | `GET /gifs` (`enabled: false` without a Giphy key)                                                                                                              |
| Calls       | `POST /chats/:chatId/call`, `GET /calls/:callId`, `POST /calls/:callId/answer`, `/end`                                                                          |
| Compliments | `GET/POST /events/:id/compliments`, `GET /me/compliments`                                                                                                       |
| Admin       | `GET/PATCH /admin/listings`, `/admin/growth/promos`, `/campaigns`, `/support`, `/sponsors`, `GET /admin/metrics`, `POST /admin/users/approve` (many at once)    |

The live socket also sends `call`, `game` and `voice`, with ids only.

## Phase 9 (built)

| Area     | Endpoints                                                                           |
| -------- | ----------------------------------------------------------------------------------- |
| Activity | `GET /me/activity`                                                                  |
| Admin    | `GET/PUT /admin/blocked-words`, `POST /admin/users/:id/erase`                       |
| Numbers  | `GET /metrics` (no `/v1`; Prometheus text; a 404 without the right `METRICS_TOKEN`) |

Added to what already existed: `post.linkPreview` (`url`, `host`, `title`, `description` or null), `post.circle.coverUrl`,
`notification.imageUrl` (the person or the page it is about), `lastMessage.event` in the chat list (`call_missed` and the
like). A text with a blocked word answers `422 words_not_allowed`.
Any route can answer `503 busy` with `Retry-After` when the database has no free connection for a while: nothing was
changed, and the same request may be sent again.

## Lounge, games night and running a circle (built)

| Area     | Endpoints                                                                                                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Circles  | `PATCH /circles/:id` (its admins; never the name), `PUT /circles/:id/members/:userId/role` (the owner), `DELETE /circles/:id/members/:userId`, `GET /circles/:id/removed`, `DELETE /circles/:id/removed/:userId` (let back in)               |
| Own work | `PATCH /posts/:id` (text; then `isEdited` is true), `GET /posts/:id/history` (oldest first), `DELETE /posts/:id` (with comments it stays: `isLeft`, no author), `PATCH /plans/:id` (`coverKey`, `isOpen`; join then gives `409 plan_closed`) |
| Lounge   | A circle with `isLounge`; its chat is opened with `POST /chats/open` (`kind: "circle"`)                                                                                                                                                      |
| Events   | `isHostless`: put up by the app, no host. `403 event_other_tier` when an event is for another tier                                                                                                                                           |
| Activity | `GET /me/activity` also says `closest`: the friend I write with most                                                                                                                                                                         |

`503 busy` with `Retry-After` also comes from a server that has more requests than it can hold. The app tries reading requests
again up to four times and waits as long as it was told.

`GET/PATCH /me/settings` has `messagesBeforeMatch`; a Meet card says `takesMessages`, and `POST /meet/messages` answers
`403 messages_after_match` to a person who switched it off. Whoever hides their active status does not see other people's.
