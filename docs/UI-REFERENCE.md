# UI reference: how we match the reference app's look

The mobile UI follows the reference app's layout, spacing, navigation and interactions screen by screen.
What we do **not** copy is anything that identifies the other product: its name, logo, illustrations,
photos, exact wording and fonts. Those live in a few replaceable places (see "Brand swap points"), so the
structure stays identical while the identity is ours.

## Workflow for building a screen

1. Open the reference capture in `design-reference/` (local only, git-ignored, see below).
2. Match the **structure**: order of elements, spacing rhythm, corner radii, which parts scroll, what sits
   in the header and the bottom bar, empty and loading states.
3. Build it only from theme tokens and the shared components (`AppText`, `Button`, `Chip`, `Card`, `Screen`,
   `AppHeader`, tab bar). No hard-coded colours, sizes or strings.
4. Write the text in `src/i18n/locales/en.json` and `ar.json` (our own wording).
5. Check light and dark, English and Arabic (RTL), small and large phones, and the touch targets (44pt minimum).

## Design tokens sampled from the reference (light mode)

| Token           | Value                 | Where it shows                         |
| --------------- | --------------------- | -------------------------------------- |
| background      | `#FAF7F2`             | Screen background, tab bar             |
| surface         | `#FFFFFF`             | Cards, bell button, inputs             |
| border          | `#E8E2D9`             | Card and chip outlines                 |
| text            | `#16141C`             | Headings and body                      |
| primary         | `#6B4FD8`             | Selected chip, main button, active tab |
| accentBlue/Pink | `#A2B1FF` / `#FFB1D0` | Brand accents, badges                  |

All in `apps/mobile/src/theme/tokens.ts`. Dark values are a first pass until the dark screens are captured.

## Layout rules observed

- Screen padding about 16dp; cards have large radii (24dp) with a hairline border and optional soft shadow.
- Filters are pill chips in a horizontally scrolling row; the selected chip is solid primary.
- Primary actions are full-pill buttons, about 52dp tall.
- Header (Home, Discover, Profile): brand mark on the left, round white bell button with an unread badge,
  then the profile avatar.
- Bottom bar: rounded top corners, four tabs (icon above label) and a **raised round Meet button in the
  centre** with a count badge; Profile shows the user's own photo.
- Empty states: soft illustration, bold title, grey explanation, one primary button.

## Screen inventory (what exists in the reference, and when we build it)

| Area           | Screens                                                                                                        | Phase   |
| -------------- | -------------------------------------------------------------------------------------------------------------- | ------- |
| Onboarding     | Get started, sign-in, signup steps, pending approval, tooltips, getting-started card                           | 1       |
| Home           | Greeting header, "Quiet week" card, "Explore communities" card, events strip, Recommended/Latest, Global posts | 2       |
| Notifications  | List, unread badge, preferences link                                                                           | 1       |
| Create menu    | Plan, Event, Community, Post, Sell something                                                                   | 2, 3, 8 |
| Plan wizard    | Activity, details, preview; skill-exchange variant                                                             | 2       |
| Event form     | Basics, schedule, venue, audience, limits, tickets and payout, conduct and publish                             | 3       |
| Community form | Name and description, category and skill, cover and submit                                                     | 2       |
| Post form      | Text, anonymous, image, poll, destination                                                                      | 2       |
| Discover       | Plans, Events (Top-rated hosts, categories), Circles, Thrift; Search; Tickets                                  | 2, 3, 8 |
| Event page     | Cover, host, when/where, rules, past events, Request ticket, invite, save                                      | 3       |
| Circle page    | Main, Posts, Events, Voice room, About (People, Photos)                                                        | 2, 7    |
| Meet           | Swipe cards, Liked you, boost, Meet Plus, preferences                                                          | 5       |
| Chat           | People, Circles, Events tabs; new message; new group; conversation; "+" menu; games                            | 4, 7    |
| Profile        | Own profile, Add friends, Verify photo, Edit profile, other user's profile                                     | 1       |
| Settings       | Account, appearance, push, email, activity, connections, payments, grow, privacy, account end                  | 1, 5    |

## Brand swap points (the only places that carry identity)

| What                           | Where                                                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| App name                       | `app.json` (`name`), `i18n/locales/*.json` (`app.name`)                                                         |
| Logo and header wordmark       | `components/AppHeader.tsx` (text wordmark today), splash and icons in `assets/images` (Expo placeholders today) |
| Centre Meet button emblem      | `components/tab-bar.tsx` (generic "people" icon today)                                                          |
| Colours                        | `theme/tokens.ts`                                                                                               |
| Fonts                          | `app/_layout.tsx` (Plus Jakarta Sans, an open-source font; Arabic font still to choose)                         |
| Illustrations and empty states | `components/ComingSoon.tsx` and future empty-state components                                                   |

## Capture status (2026-12-15)

Captured as `.png` + `.txt` in `design-reference/` (light mode, English, Android 1080x2400):
`home`, `notifications`, `create-menu`, `discover-plans`, `discover-events`, `discover-circles`,
`discover-thrift`, `meet`, `chat`, `chat-circles`, `chat-events` (see note), `profile`.

Notes:

- `chat-events` could not be selected by label, so it may repeat `chat-circles`; re-capture it by position.
- **Create menu** is a bottom sheet: drag handle, large "Create" title with a round close button, then a
  2-column grid of rounded cards, each with a pastel icon tile, bold title and one-line description
  (Plan, Event, Community, Post, Sell something; the last sits alone on the third row).
- **Home** shows a time-of-day greeting with the user's first name in a large bold heading, then dismissable
  cards ("Quiet week with your friends", "Find your community"), the events strip, the Recommended/Latest
  chips with the Global posts switch, and a floating **Create** button above the tab bar.
- Captured since: own profile (top and scrolled), Add friends, Verify photo, Edit profile (3 screens) and the whole
  Settings page (one long scrolling list: Account, Appearance, Notifications, Activity & content, Connections,
  Payments, Help & support, Log out). The Phase 1 screens follow these.
- **Sign-up and onboarding (captured 2026-12-16, a fresh account):**
  - Welcome: logo, "Discover your city's social life", big two-line promise, **Get started** and **I already have an account**.
  - Sign-up is **two steps** with a two-segment progress bar. Step 1: Continue with Google, "or use email instead", Name, Email,
    a reassurance card ("Real people, reviewed first"). Step 2 "Secure your account": a card showing the name and email, Password
    (8+ characters), **Confirm password**, an **"I agree to the Terms, Community Guidelines and Privacy Policy" checkbox**,
    Back and Create account. No email code is asked at this point. A phone password-manager offer follows.
  - Then a **5-step onboarding wizard** ("A little about you", mascot, "Step N of 5" bar, Back / Continue):
    1. "What's your name?" (prefilled, "cannot change after approval"), Date of birth (18+, day/month/year wheels), Gender (Male/Female, private, cannot change).
    2. "What can you teach?" skill chips, search, "Show more skills", up to 5, optional.
    3. "What do you want to learn?" same, up to 5, optional.
    4. "Add a short bio" (optional) and **Your location (required)**: "Use my current location", Country, City (search sheet).
    5. "Add a profile photo": large drop area, **REQUIRED** tag, drag to reframe, optional invite or referral code ("a member referral gives tier 1 access
       without waiting for approval"), **Finish onboarding**. Finishing without a photo shows "Upload a profile picture before finishing onboarding."
  - After "Finish onboarding" a confirmation asks "Send your profile for review?"; then one calm card: "Your profile is waiting for approval", "Enable notifications"
    (optional) and **Check approval status**, which answers inline ("Not approved yet... check again later").
- **Ours follows this** (built 2026-12-16): two-step sign-up with a progress bar, confirm password and the agreement box (consent is stored with a timestamp);
  the five-step wizard; a required city and photo; the confirmation; the waiting card with the same inline answer; and the server refuses to approve a profile that
  was never sent for review. **Deliberate differences:** gender also offers "Other" (the API supports it); the birthday uses three small pickers instead of wheels;
  no "use my current location" yet (needs a location permission and reverse geocoding); no referral/invite code field yet (Phase 8, growth); "Terms / Guidelines / Privacy"
  are plain text until those pages exist (Phase 9); no "enable notifications" button until push exists (Phase 4); the reference states "usually within 6 hours" and we promise no time.
- Not yet captured (do next, one phase ahead of building): every create form, event page, circle page, other people's profiles, settings sub-screens, dark
  mode, Arabic. The Meet swipe card,
  conversation, voice room and games need real actions and are captured only with the author's approval.
- Phase 1 screens (sign-in, sign-up, profile, edit, settings, friends, notifications) are built from these captures; Phase 0 screens were placeholders that use these tokens and the same tab bar; they have been
  type-checked, linted and bundled but not yet run on a device.

## Phase 2 screens (built 2026-12-16 to 18, compared 2026-12-18)

First pass (2026-12-18) used the captures of 2026-12-15 (home, create menu, Discover, notifications, profile,
settings). The second pass (2026-12-21) used the live reference and is described in the next section.

Changed to match:

- Discover: underline tabs, Plans first, a sliders icon for the category filter.
- Circle cards: a bordered card with the cover, a rounded-square category badge, two lines for the name and a
  full-width soft button.
- A city without plans: a card with a tinted banner naming the city, four suggestion pills and one button (our words).
- Create menu: a sheet with a handle and a close button, two columns of cards with pastel icon tiles.
- Notifications: an icon tile, a label saying what it is about, a relative time, a chevron and a shortcut to the
  notification settings.
- The Profile tab shows the person's own photo.
- Saved, My content and Your activity sit in Settings under "Activity and content"; the profile keeps "My posts".
- From the written study: a Voice room tab on the circle page ("coming soon"), "Make a plan" on the circle's Posts tab,
  "All" in Saved, "Circles" in Your activity, My content split into plans, circle posts and feed posts, and Cancel on
  the first step of the plan wizard.

Still different:

- Profile: the reference writes the name and age range over the photo, shows meetup, plan and community counters and a
  round completion ring. Ours lists the name under the photo and has no counters (they need a new API field).
- Discover has no ticket button or events strip (Phase 3), and no filter button beside the tabs (its purpose was not
  studied).
- "Your activity" has no events or photos yet (Phase 3).
- The plan page says the exact place is shared with accepted people; the plan chat comes in Phase 4.
- The Meet emblem, the gradient on the create button, names and wording are deliberately our own.

## Matched against the live reference (2026-12-21)

The owner signed in to the reference app and the screens were looked at (view only: nothing was joined, liked,
posted or sent). Captures stay in the git-ignored `design-reference/phase2/`. Changed to match, with our own wording:

- Every screen header: a round back button and a left-aligned title (a cross for the create-post screen).
- Home and circle posts: sorts are tinted when chosen and plain otherwise; circle posts use a segmented Latest / Default.
- Post card: a bordered round "..." button, a sentence-case "New here" tag, a long relative time ("1 day ago"), an
  "n likes" line, then Like, comment count and share under a divider.
- Post page: comments sit under a "Comments" heading with the Anonymous switch beside it; each comment has Like,
  Reply and its age; replies open under their comment; the bottom bar has picture, text and a send button.
- Circle page: a cover with the name, skill and member count on a gradient and round bottom corners; a full-width
  "Join circle"; Main tab with place and "Since" chips, a tinted About card and "Run by"; Events tab with
  upcoming and past counts; About tab with a People button.
- Discover: the tab row ends in a round button (the filter mark; ours opens search for that tab). **Plans is a deck
  of cards** (Open plan tag, author, day, title, place, "n interested", Skip and "I'm in").
- Search: a purple-outlined field with Cancel, tinted tabs (All, Plans, Events, Circles), "Explore topics" and
  coloured topic chips. Events says they are coming.
- My content: an intro card and four cards (Plans, Events, Circle posts, Feed posts) that open the lists.
- Saved: an intro card with the number of saved items and the current view, tinted filters, an empty state with a button.
- Your activity: a "Private" tag and four counters (events, circles, people, photos).
- Create plan: step label with the progress bar, a heading and subtitle per step, activity tiles with a line each, a
  dashed "Something else", a suggested title, day tiles and a stacked Continue / Cancel footer.
- Create post: a cross, a card with the writing area, picture and poll tools and a Post button.
- Create circle: named progress steps (Basics, Category, Finish), a heading, placeholders and counters.

Still different (deliberate or not yet possible):

- GIF comments (needs a provider). The plan deck's weekly "start conversations" card (needs chat, Phase 4).
- Profile counters and completion ring; Home events section; Discover ticket button; photos in Your activity (Phase 3).
- The plan wizard has no "private plan group" note: that group is Phase 4.
- Pastel tints, artwork, names and wording are our own.

## About `design-reference/`

Screenshots and text dumps of the reference app's screens, captured on an emulator with a test account.
They contain other people's faces and a real person's profile, so the folder is **git-ignored and must never
be committed, uploaded or shared**. Each capture has a `.png` and a `.txt` (element labels and positions).
To re-capture: start the Android emulator, open the app and run the capture helper (not part of the
repository; ask the author).
