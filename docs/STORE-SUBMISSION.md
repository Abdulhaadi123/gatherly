# Going into the stores

What Google Play and the App Store ask for, what the repository already answers, and what only the owner can do.
Rules change: read the store's own page again on the day.

## 1. What only the owner can do

| What                                                                     | Why                                                                        |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Google Play developer account (a company one needs a D-U-N-S number)     | new personal accounts must first test with a group of people for two weeks |
| Apple Developer Program, as a company                                    | dating features and payments are reviewed more strictly                    |
| Bank and tax forms in both consoles                                      | without them nothing can be sold                                           |
| Expo account, project id (`eas init`)                                    | builds and push notifications                                              |
| Firebase project, and an APNs key                                        | push notifications on Android and iPhone                                   |
| RevenueCat account, products with the prices of `features/meet/store.ts` | the paid plans                                                             |
| Company name, address, support address in `site/site.json`               | the public pages; `build.mjs --release` refuses to go on without           |
| A lawyer's reading of `site/pages/{terms,privacy,guidelines}.html`       | they describe the app truthfully but are drafts                            |

## 2. Before each build

1. `site/` is online, and `EXPO_PUBLIC_SITE_URL`, `EXPO_PUBLIC_SUPPORT_EMAIL` and `EXPO_PUBLIC_API_URL` are set in
   `apps/mobile/eas.json`. Then the documents are linked at sign-up, in Settings and under the paid plans.
2. `pnpm verify` is green. `pnpm --filter @gatherly/mobile doctor` has nothing to say.
3. `version` in `app.json` is raised for something people will notice. Build numbers count up by themselves.
4. `eas build --profile preview`, and the walk through the app below, on a real phone of each kind.
5. `eas build --profile production`, `eas submit`. It arrives as a draft for internal testers, never directly for everybody.

The walk: sign up, be approved, change the photo, post, comment, chat with a voice note, buy a ticket, report and block
somebody, delete the account. Once in English and once in Arabic.

## 3. What reviewers look for

| Rule                                                    | Where it is                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Agreement to rules that tolerate no abuse               | sign-up does not go on without it; links to the terms, guidelines and privacy policy             |
| Filter for objectionable words                          | admin panel → Blocked words, on everything members write                                         |
| Report content and people                               | on every profile, post, comment, message, event, plan, review and listing                        |
| Block people                                            | on every profile and chat; both disappear for each other                                         |
| Somebody acts within 24 hours                           | `docs/SUPPORT.md`; the queue on the panel's first page                                           |
| A published way to reach us                             | Settings → Help, and `support.html`                                                              |
| Delete the account in the app                           | Settings → Delete account                                                                        |
| Delete it without the app (Google Play asks for a link) | `delete-account.html`; the owner does it in the panel on the person's page                       |
| Buy digital things only through the store               | plans and boosts do. Event tickets are for something in the real world, so transfers are allowed |
| Restore purchases                                       | the button exists; it works once RevenueCat is connected                                         |
| Adults only                                             | the birthday is asked at sign-up and the API refuses anybody under 18                            |
| Permissions explained and few                           | camera, microphone, photos, rough location, notifications; each asked when it is needed          |

**Give the reviewers an account** that is already approved, with friends, a chat and a ticket, and say in the notes that new
profiles are approved by a person. Otherwise they see only "waiting for approval" and turn the app down.

**Say what it is.** A community app with a dating part: category Social, age 17+/18+. Google Play asks separately
about dating apps and the standards on child safety; the answer to the second is a page of the guidelines and the support address.

## 4. Answers for the privacy forms

Google's "Data safety" and Apple's "App privacy" ask the same things. Nothing is used to track people or for advertising, and
nothing is sold. Everything travels encrypted, and people can ask for deletion.

| Data                                    | Collected                         | Why                                      | Tied to the person | Can they refuse             |
| --------------------------------------- | --------------------------------- | ---------------------------------------- | ------------------ | --------------------------- |
| Name, email, birthday, gender, city     | yes                               | account, profile                         | yes                | no                          |
| Photos, voice notes, videos             | yes                               | profile, posts, chat                     | yes                | all but one profile photo   |
| Messages                                | yes                               | chat                                     | yes                | yes                         |
| Approximate location                    | yes                               | distance on Meet                         | yes                | yes, off unless switched on |
| Precise location                        | **no**                            | the permission is taken out of the build |                    |                             |
| Pictures of the face, for the check     | yes, deleted once checked         | verified tick                            | yes                | yes                         |
| Purchases, transfer receipts            | yes                               | tickets, plans, refunds                  | yes                | yes                         |
| Bank account                            | hosts and refunds only, encrypted | paying people out                        | yes                | yes                         |
| What they do in the app                 | yes                               | suggestions, safety                      | yes                | no                          |
| Device address for notifications        | yes                               | notifications                            | yes                | yes                         |
| Crash reports, advertising id, contacts | **no**                            |                                          |                    |                             |

Apple asks separately about **face data**: what is collected (five pictures, only when somebody asks for the verified tick), what for (to
compare them with the main photo), who gets it (nobody else, it stays on our server) and for how long (until it is decided; nothing that
describes the face is kept). Have the lawyer read this part of the privacy policy: some countries want separate consent, which the
screen before the check asks for.

Change this table, `privacy.html` and the two forms together whenever a feature or a library changes what is collected.

## 5. What the build contains

Read from the generated native settings with `pnpm exec expo config --type introspect` in `apps/mobile`:

- Android: internet, vibrate, microphone, camera, rough location, notifications, and storage only up to Android 12. Exact location
  and "draw over other apps" are blocked in `app.json`. Backups to Google are off.
- iPhone: reasons for camera, microphone, photos and location, in English and Arabic. No background modes, no tracking, only
  exempt encryption. The privacy manifest lists the system functions Expo and React Native use.
- When real sound comes to voice rooms and calls, the microphone texts must mention it, and calls that go on with the
  screen locked need a background mode that both stores ask about.

Check this list after adding a library: some switch on permissions by themselves (`expo-audio` added background playback until it
was turned off).

## 6. Pictures and words for the listing

Own screenshots with made-up members only (`pnpm dev:stack` has some), a 1024 px icon, a 1024 × 500 px banner for Google Play,
and a title, a short and a long description in English and Arabic. Never a capture from the app this one is modelled on.
