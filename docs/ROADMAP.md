# Roadmap: every phase and what it covers

Gatherly is a full-featured clone of the reference app's behaviour. Layout, flows and features follow
the reference; the brand (name, logo, artwork, copy, photos) is our own. This file is the source of
truth for scope: **a feature that is not here is not planned, and a feature here must not be missed.**

Durations are rough estimates for 4 to 5 people and shrink with the parallel tracks noted below.
Tags in `[brackets]` point at the database area that supports the feature (see `DATABASE.md`).

| Phase | Name                          | Weeks | Calendar                    |
| ----- | ----------------------------- | ----- | --------------------------- |
| 0     | Foundation                    | 4     | Month 1                     |
| 1     | Identity, profile, admin base | 5     | Month 1-2                   |
| 2     | Circles, plans, feed, search  | 6     | Month 2-4                   |
| 3     | Events, tickets, payments     | 7     | Month 4-6                   |
| 4     | Chat and notifications        | 6     | Month 4-6 (parallel with 3) |
| -     | **Soft launch in one city**   |       | Month 6                     |
| 5     | Meet (swipe), Plus, boost     | 8     | Month 7-8                   |
| 6     | Trust, verification, safety   | 4     | Month 8                     |
| 7     | Voice room and games          | 10    | Month 8-10                  |
| 8     | Thrift, growth, extras        | 5     | Month 10                    |
| 9     | Hardening and public launch   | 3     | Month 10-11                 |

## Phase 0: Foundation (this repository, done)

- [x] Monorepo (pnpm + Turborepo): `apps/api`, `apps/admin`, `apps/mobile`, `packages/api-client`
- [x] Tooling: Prettier, ESLint/oxlint, TypeScript strict, `.nvmrc`, editorconfig, CI, Dependabot, PR template
- [x] Local services (`infra/docker-compose.yml`), Dockerfiles for API and admin
- [x] API skeleton: config validation, structured logging, request ids, error envelope, rate limiting
      (Redis-backed option), health probes, versioned routes, OpenAPI export, graceful shutdown
- [x] Typed API client generated from the OpenAPI contract
- [x] Mobile shell: five tabs with the raised Meet button, design tokens, English + Arabic (RTL), dark mode,
      force-update gate, typed API access
- [x] Admin shell: layout, module map tied to phases, login screen (UI only)
- [x] Complete database design for **all** phases: 69 tables, constraints, ledger rules, search indexes,
      migration tests on a real Postgres engine
- [x] Docs: architecture, scalability, security, database, API contract, ADRs, UI reference
- [ ] Not in Phase 0 by decision: deploying anywhere. Staging comes when Phase 1 needs real sign-in.
- [ ] Open decisions: payment method (ADR 0005), chat build-vs-buy (ADR 0006), voice/media provider (ADR 0007), final brand name

## Phase 1: Identity, profile, settings, admin base (built; see status below)

- **Onboarding**: Get started, "I already have an account", value-proposition screens, "Got it" tooltips,
  "getting started" card, pending-approval screen, approved notification
- **Sign-in**: Google, email; refresh sessions `[AuthIdentity, Session, Device]`; log out; login methods; deactivate; delete account
- **Profile** `[User, UserPhoto, UserSkill, UserPrompt, UserInterest]`: up to 6 photos with main-photo crop and
  replace, "Next photo idea", name (changeable only through an admin request), bio 500, university, workplace,
  city (required), date of birth (private, shown as a 5-year range), gender (support changes it), teach and
  learn (5 each, skill chips), conversation starters (about 20 questions, 3 answers, 200 characters),
  completion % with next step, trust score display, interests, meetups/plans/communities counters, rating
- **Other people's profiles**: badges, Connect, Report, Block
- **Friends** `[FriendInvite, Connection, Block]`: 8-character friend code valid 3 days, share link, copy, find
  friend, your connections, requests, sent requests, blocked list
- **Settings** `[UserSettings]`: language (English, Arabic, phone), dark mode, push toggles (Messages, @all,
  Connections, Communities, Events, Games, Discovery), email toggles (upcoming events every 10 days, plan
  replies), privacy toggles (Show me on Meet, small-group activities, read receipts, active status, activity
  to friends, weekly recap)
- **Notifications** `[Notification, Device]`: bell with unread count, list, preferences shortcut, push token registration
- **Admin v1** `[AdminUser, AdminAuditLog, ProfileChangeRequest]`: sign-in with 2FA, users, approval queue,
  ban/suspend, name and gender requests, audit log

### Phase 1 status (2026-12-16)

Built and tested: everything above **except** Google sign-in (paused by decision: the button is in the UI, disabled)
and these items that need a real environment or a later phase:

- **Push delivery**: device tokens are stored and notifications are created; sending arrives with Phase 4.
- **Face check / "Verify my photo"**: the card is present with "coming soon" (Phase 6).
- **Apple sign-in, real email provider, real photo bucket**: code paths exist (SMTP and S3 drivers); they need staging credentials.
- **Reference UI**: onboarding welcome/sign-up step 2 were not capturable without signing out of the reference account; screens follow the
  reference's structure from the study, to be compared once captured.
- Run on an Android **emulator** (2026-12-16): sign-up, the five onboarding steps with a photo upload, sending the profile for review, the waiting card and approval from the admin.
  Not yet on a real phone or on iOS. The admin panel was driven in a browser against the dev stack (sign-in, two-factor, approval, audit log).

## Phase 2: Circles, plans, feed, search

- **Circles** `[Community, CommunityMember, CommunityInvite, CommunityPhoto]`: create (name 26, description 45
  words, 12 categories, skill or "Not targeting a specific skill", cover required, show-creator checkbox,
  submit for approval), Suggested for you, category filter, Join / Request to join, leave, share, "Run by",
  People, Photos gallery, **Invite connections** (each friend once) and Share outside, "Create a Plan in this community"
- **Plans** `[Plan, PlanTaggedFriend, PlanParticipant]`: 3-step wizard, six activities plus "More activities",
  custom activity, friends-only (default on), first-timers welcome, day within the next 6, optional location,
  friends count and tags (name shown after accept), cover, 200-character title, 7-day expiry, plan group,
  empty city state with 4 suggestions
- **Skill exchange**: Teach, Learn, Practice; skill search and chips; switch to a regular plan
- **Home**: greeting, "Quiet week" card, "Explore communities" card (dismissable), events strip (See all,
  Upcoming, My events), Recommended and Latest, Global posts switch
- **Posts** `[Post, PostImage, Poll, PostLike, Comment]`: text 5000, anonymous, image, poll (multiple choice),
  target feed or community, community guidelines, likes and likes list, comments (anonymous, image, GIF),
  share, report, "New here" badge, link preview
- **Search**: All, Plans, Events, Circles, topic shortcuts (Coffee, Board games, Art, Sports), own-city only,
  per-tab search for plans, events, hosts, circles
- **Saved** `[SavedItem]` (All, Community, Event, Plans, Users), My content (manage and delete), Your activity
- **Admin**: circle approval queue, reports queue, post moderation

### Phase 2 status (2026-12-21)

Built and tested: circles, posts (polls, anonymity, comments with replies and likes, reports), plans and skill exchange (Plans shown as a swipe deck), Home feed,
search, saved, my content, your activity, circle approval and content take-down. Run on an Android emulator.

Still open:

- GIF comments (needs a provider). Link previews, the events strip and event search come with Phase 3.
- The circle photo gallery and Voice room tabs wait for events (Phase 3) and Phase 7.
- Editing a circle, post or plan; managing circle members and admins (the reference screens were not studied).
- The plan deck's weekly progress card needs chat (Phase 4). Other reference differences: `UI-REFERENCE.md`.

## Phase 3: Events, tickets, payments

- **Create event** `[Event, EventCoHost]`: new or duplicate a past event, cover, name 200, date and time with
  60/90/120/180-minute shortcuts, area (public) and exact venue (after confirmation), community, skill,
  co-hosts (max 5, name shown after accept), Everyone / Men only / Women only (immutable), registration
  cutoff (default 4 hours), RSVP limit, approve-before-join, featured (via the team), host Code of Conduct,
  description 5000 (bank details not allowed)
- **Paid events** `[TicketType]`: up to 5 ticket options, default "Standard ticket", price minimum Rs 300,
  host payout account (bank or wallet, title, number/IBAN, encrypted), ticket host agreement
- **Discover Events**: Top-rated hosts, Upcoming, View past, All/Going/Past, Schedule, 8 categories, Browse
  communities, Share this week's events
- **Event page**: "X invited you" deep link, fullscreen cover, Send to a friend, Verified host, When/Where,
  Read more, Rules, host's past events, Ask someone to come, Save, Community Guidelines, Report
- **Tickets** `[Registration, Payment]`: Request, approval, payment, confirmation, venue unlock, free RSVP,
  Tickets screen (Going / Hosting / Past, All / Plans / Events), **Refund request** form
- **After the event** `[EventPhoto, EventReview]`: photo wall (attendees only), rating and review of the host,
  Top-rated hosts ranking, circle gallery "Submit"
- **Hostless auto events** (vote in event chat), Tier 1 only, user tiers, featured events
- **Money** `[Payment, LedgerEntry, Payout, RefundRequest, HostPayoutAccount]`: append-only ledger, host 85% /
  platform 15% (a setting, not a constant), payouts, refunds
- **Admin**: payment verification, refunds, payouts, featured events, hostless events
- Scale: seat guard in one conditional UPDATE, idempotency keys, spike test with 500 simultaneous requests

### Phase 3 status (2026-12-22)

Built and tested, including photo wall, invites, duplicate and edit, co-hosts and the admin events page. Manual
payments (ADR 0005). Not built: hostless events, user tiers, payment gateway, reporting a single event photo.

## Phase 4: Chat and notifications (parallel with Phase 3)

- **Tabs**: People, Circles, Events; empty states "Find groups" and "Explore events"; New message (search
  people, groups, events); New group (name, connections of the same city and tier, max 50)
- **Circle chat**: "Stay on topic" popup, Community admin badge, reactions, "Introduce yourself" hint, mute
- **Event chat** (attendees only), **plan group** (exact location shared here)
- **Message box**: text, photo, camera, GIF, **poll**, voice note, @all; "Voice chat" and "Game" buttons stay
  hidden until Phase 7
- Read receipts, active status, block and report from chat, system messages
- **Push**: every category toggleable; in-app notifications; email (upcoming events, plan replies)
- Scale: WebSocket gateway with Redis pub/sub, push through a queue in batches, 1,000+ live connections test

### Phase 4 status (2026-12-22)

Built and tested: the three lists, direct, group, circle, event and plan chats, live updates over `/ws`, text, photo,
camera, poll, voice note, `@all`, replies, reactions, read receipts, mute, report, and push sending. Not done: GIFs
(needs a Giphy key), delivery of push to a real phone (needs Firebase and a development build), the "Introduce
yourself" hint if the reference shows more than the captures did, the plan deck's weekly progress card.

### Soft launch (end of month 6)

Phases 1-4 in one city with 200-500 people, to get real hosts and feedback before building Meet and games.

## Phase 5: Meet and revenue

- Swipe cards (photo, name, age, city, "Recently active", about me, I can teach), like / pass, match and chat,
  "Block or report" `[MeetSwipe, Match]`
- **Liked you** (blurred), "1 like you haven't swiped back on", match notification, Profile viewers `[ProfileView]`
- Meet preferences: "Share my distance" (both sides), airplane icon for another city, "Show me on Meet",
  "Preview Meet profile"
- **Meet Plus** `[Subscription]`: weekly Rs 500, monthly Rs 1,000, 80+ right swipes a day, profile viewers,
  "liked you" on monthly only; Google Play and App Store billing through RevenueCat; manage subscriptions
- **Feature my profile** `[MeetBoost]`: Rs 1,500 for 24 hours, audience (Everyone / Women / Men) and age range, results
- Admin: subscriptions, boosts, refund review
- Needs a second study of the reference app (swipe, match screen, checkout) before building

## Phase 6: Trust and safety

- Face check ("Start face check", "Change profile photo", "Help & account options", "Not now") `[FaceVerification]`
- Verified badge (removed when the main photo changes), trust score `[TrustEvent]`, user tiers
- Badges: Verified member, Top-rated host, Community admin, ranking
- Moderation: reports workflow, warnings, mute, ban, appeals, rate limits, 18+ gate

## Phase 7: Voice room and games

- **Voice room** `[VoiceRoom]`: per circle, "0 / 10 in the room", join, mute, admin controls (media provider ADR 0007)
- **Two-player** (challenge card, "first to accept plays", cancel, leaderboard): 8-Ball Pool, Connect Four,
  Scrabble, Sequence, Ludo, Hangman, Draw & Guess, Bullseye, Dots and Boxes, Knockout, Chess (5|5 or 10 min)
  `[GameSession, GamePlayer, GameStat]`
- **Group**: Trivia Night (10 questions, faster correct answers score more), Hot Takes (profile ranking "#1 in Hot Takes")
- Needs a second study of the reference app (voice room, game play) before building

## Phase 8: Thrift and growth

- **Thrift** `[ThriftListing]`: Sell something (minimum Rs 300), review, My listings, safety warning, search; no payment or delivery handled
- Support advertising in your city `[Sponsor]`, Invite one friend, Instagram featured-event flow
- Weekly recap `[WeeklyRecap]`, rankings, "most messages with", promos `[Promo]`, campaigns `[Campaign]`
- Admin v2: dashboards, bulk actions, campaigns

## Phase 9: Hardening and launch

- 10,000-user load test, spike and soak tests, database tuning
- Security review and penetration test, backup restore drill
- Store submission (user-generated-content, report, block and account-deletion rules), privacy forms
- Runbook, status page, support process

## Known unknowns (need the reference app or a decision)

Voice room internals, game play and leaderboards, 1-to-1 chat screen, swipe and match screens, ticket
payment method, Meet Plus checkout, face-check steps, signup step 2, Login methods, Deactivate and Delete
screens, iOS differences. None blocks Phases 0-4.
