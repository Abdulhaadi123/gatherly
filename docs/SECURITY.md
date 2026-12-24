# Security baseline

The app handles identity, photos, private locations, chat and money. These rules apply from the first
line of code. The review in Phase 9 checks each one.

## Identity and access

- Sign-in with Google, Apple and email. Passwords (email sign-in only) use **Argon2id**; only hashes are stored.
- Short-lived access tokens (about 15 minutes) and rotating refresh tokens. Only the **hash** of a refresh
  token is stored (`sessions.tokenHash`), so a database leak cannot log anyone in. Sessions can be revoked.
- Admin accounts are separate from app users (`admin_users`), require **2FA (TOTP)**, have roles
  (`SUPER_ADMIN`, `ADMIN`, `MODERATOR`, `FINANCE`, `SUPPORT`) and every action is written to `admin_audit_logs`.
- Authorisation is checked on the server for every request (ownership and role); the app hiding a button is never the control.
- Blocked users cannot see, message or find the blocker anywhere (enforced in queries, not only the UI).

### How this is built (Phase 1)

- Refresh tokens rotate on every use; presenting an old one revokes the whole session family (a 10-second grace
  covers a lost response, and the used session points to the one that replaced it, so a phone that never got the
  answer can ask again). Logout, password change, suspension, ban and account deletion revoke sessions at once
  (Redis denylist plus a 60-second status cache that admin actions invalidate).
- Sign-in lockout is keyed by IP and email (5 failures, 15 minutes). Messages never reveal whether an email exists.
- Email codes are stored as HMAC hashes, expire in 15 minutes, allow 5 attempts (counted before the guess is checked, so guesses sent
  at once count too) and are single use.
- Admin tokens use their own secret and audience; two-factor is mandatory (admins without it can only reach the
  setup call); TOTP secrets are AES-256-GCM encrypted; used codes cannot be replayed; the admin cookie is
  `httpOnly` + `SameSite=Strict`.
- Photos upload straight to storage with a signed, size-limited, type-limited ticket; the API verifies the object
  exists before registering it. Photo keys include the owner, so one user cannot register another's file.
- Pending-approval accounts can only reach auth, their own profile, photos, settings and notifications.
- Account deletion erases personal data and keeps an empty shell row so references (reports, audit) stay valid. First
  it cancels the person's coming events (with refunds), hands over their circles and gives up unpaid seats. The payout
  account stays while money is still owed.
- Coming back from a deactivated account restores the state it had: an account that was never approved waits again.
- The app empties its cached data whenever a session ends, so the next person on the phone sees nothing of the last.

### Trust and safety (Phase 6)

- The pictures of a face check are private, compared on our own server (ADR 0008), seen only by moderators and only when
  the server is not sure, and deleted once it is decided or the main photo changed. The numbers that describe a face are
  never stored. A new main photo removes the verified tick. Five checks a day at most.
- The prompts are chosen by the server, new for each check, valid for three minutes and used once. The model may say yes or
  "try again"; a "no" always comes from a person.
- A muted account can read but not publish: every publishing route carries `@Publishes()` and the access guard refuses it.
- Appeals are open to people who cannot sign in, so they check email and password with the same lockout as sign-in.
- Warning, muting, changing a tier, pinning a post and every review decision leave an audit entry.
- Someone's own score of another member is never shown to anybody else.

### Games and voice rooms (Phase 7)

- The server keeps every game and checks every move. A phone never receives what its player may not see (the word in
  Hangman, the other player's letters, the right answer of a quiz before the round is over).
- Voice rooms are for members of the circle. The pass for the media server is valid for ten minutes and for one room.
  Muting somebody or taking them out is done on the media server as well, not only in the app.

### Growth and hardening (Phases 8 and 9)

- An admin route that names no role refuses everybody. `test/access.e2e-spec.ts` walks through every route of the API: who
  gets in without signing in, as a member, and as each admin role.
- `/metrics` needs its own token and answers 404 without it; keep it closed at the load balancer as well.
- Link previews: the server opens addresses that members write, so it only talks to public ones. The name is looked up once
  and that very address is connected to, redirects are checked again, and time, size and type are limited.
- GIFs may only point at Giphy's own servers, otherwise a picture could tell a stranger who opened a chat.
- Blocked words are checked on the server for every route that publishes. Pages the admins link to can only be a screen of
  the app or an `https://` address.
- Somebody who asks by mail to be deleted is erased by a super admin, who types the address the mail came from; it must be
  the account's. It leaves an audit entry.
- An invite code lets one person in without a moderator; its owner is known, and each member has only one.

## Data protection

- TLS everywhere. HSTS and other headers set by Helmet (API) and `next.config.ts` (admin).
- Secrets live in the cloud secrets manager. Nothing secret is committed: `.env*` is git-ignored, only
  `.env.example` files are tracked. Mobile `EXPO_PUBLIC_*` variables are public by design.
- Bank and wallet numbers (`host_payout_accounts`, refund details) are encrypted at the application layer
  with a key kept outside the database; only the last 4 digits are stored in clear.
- Exact venue, exact plan location and date of birth are private fields, revealed only when the rule allows it.
- Photos live in a private bucket behind signed URLs. A picture on an anonymous post or comment has a link that does
  not name its author.
- Logs redact `authorization`, cookies, passwords, tokens and OTPs (`REDACT_PATHS` in `logger.ts`).
- Personal data is never used in URLs. Error responses never leak stack traces or SQL (verified by a unit test).

## Input and abuse

- Every input is validated with a schema (Zod) and size-limited; JSON body limit stays at the default 100 kB (uploads use signed URLs).
- Rate limits on all routes, per signed-in person and per address otherwise; stricter on login, codes, reports and
  messages. Counters are shared across instances through Redis.
- Uploads: content-type and size checked, filenames never trusted. A profile photo is opened on the server for its small
  copy, and refused when it is no picture. The files themselves are not re-encoded yet; the phone removes location and device tags.
- Reporting, blocking, muting and ban tools exist from Phase 1 and the report queue from Phase 2.
- Anonymous posts hide the author from users, never from admins.

## Money

- Amounts are integers in minor units. The ledger is append-only (trigger-enforced).
- Webhooks (gateways, stores) are verified by signature and are idempotent.
- No card data ever touches our servers; a PCI-compliant provider or the store handles it.
- Refunds and payouts need a role with `FINANCE` and leave an audit entry.

## Supply chain and operations

- Lockfile is committed and installs use `--frozen-lockfile`. pnpm blocks dependency install scripts by
  default; only `esbuild` and the Prisma packages are approved (see `pnpm-workspace.yaml`).
- Dependabot opens weekly update PRs. CI blocks merges on lint, types, tests and build. `audit.yml` looks every Monday for
  known holes in what we ship; accepted ones are listed with the reason in `pnpm-workspace.yaml`.
- Containers run as a non-root user with a read-only-friendly layout.
- Backups: automated database backups with point-in-time recovery, and a daily dump in a second region
  (`infra/backup`). `backup.e2e-spec.ts` proves that the check after a restore finds what is missing; the drill on the real
  database runs before launch.

## Compliance to prepare before launch

Terms of service, privacy policy, community guidelines, 18+ gate, account deletion flow (store requirement),
data-retention schedule, content-moderation policy. Drafts of the pages are in `site/`; a lawyer has not seen them. The answers for the
stores' privacy forms are in `STORE-SUBMISSION.md`.
