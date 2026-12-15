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

## Data protection

- TLS everywhere. HSTS and other headers set by Helmet (API) and `next.config.ts` (admin).
- Secrets live in the cloud secrets manager. Nothing secret is committed: `.env*` is git-ignored, only
  `.env.example` files are tracked. Mobile `EXPO_PUBLIC_*` variables are public by design.
- Bank and wallet numbers (`host_payout_accounts`, refund details) are encrypted at the application layer
  with a key kept outside the database; only the last 4 digits are stored in clear.
- Exact venue, exact plan location and date of birth are private fields, revealed only when the rule allows it.
- Photos live in a private bucket behind signed URLs; selfies for face check are deleted after review.
- Logs redact `authorization`, cookies, passwords, tokens and OTPs (`REDACT_PATHS` in `logger.ts`).
- Personal data is never used in URLs. Error responses never leak stack traces or SQL (verified by a unit test).

## Input and abuse

- Every input is validated with a schema (Zod) and size-limited; JSON body limit stays at the default 100 kB (uploads use signed URLs).
- Rate limits on all routes, stricter on login, OTP, report and message sending. Counters are shared across instances through Redis.
- Uploads: content-type and size checked, images re-encoded server-side, filenames never trusted.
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
- Dependabot opens weekly update PRs. CI blocks merges on lint, types, tests and build.
- Containers run as a non-root user with a read-only-friendly layout.
- Backups: automated database backups with point-in-time recovery; a restore drill runs before launch.

## Compliance to prepare before launch

Terms of service, privacy policy, community guidelines, 18+ gate, account deletion flow (store requirement),
data-retention schedule, content-moderation policy. Owners and drafts are tracked in Phase 6 and 9.
