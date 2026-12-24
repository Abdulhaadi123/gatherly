# Differences from the reference app

Compared screen by screen on 2026-12-22 and 23: the live reference app and our app on the same emulator, looking only.
Tick a line when it is built **and** seen on the emulator. Name, logo, artwork, wording and photos stay our own, so
those are never listed here. Captures live in the git-ignored `design-reference/live` and `design-reference/ours`.

**Not comparable** (needs real actions on the reference account): inside a chat conversation, buying a ticket or
asking for a refund, the guest list, running a circle of one's own (see the last section). The sign-up cannot be opened again without signing the account out: ours was
compared on 2026-12-23 with the captures made during the real sign-up.

## Look, everywhere

- [x] Tab bar: a white sheet with rounded top corners and a shadow, the middle button raised out of it.
- [x] Chat screens use a white background.

## Profile (own and other people)

- [x] The main photo fills the top; name, age range and city are written over a fade; settings button on the photo.
- [x] Buttons carry icons (Edit profile, Add friends).
- [x] Completion is a ring with the next step and a chevron.
- [x] Counters: meetups, plans created, circles (needs an API field).
- [x] Interests, "can teach" and "wants to learn" chips on the own profile.
- [x] A "posts and comments" row that opens a screen with Posts and Comments tabs.
- [x] Chips at the end: city, age range, month joined.
- [x] Create button on the profile tab.
- [x] Other people: verified-host chip, rating card, large About card, prompts, more photos, a fixed bar with
      Connect and Message.

## Edit profile

- [x] Section headings with a line of help under them.
- [x] Photo tiles with a dashed border and a filled plus; "MAIN" badge; "next photo idea" card with progress.
- [x] Birthday is picked from a date picker (ours asks to type YYYY-MM-DD).
- [x] Skills are chips with a search box on the page (ours opens a chooser).
- [x] One "answer a prompt" button; a "sent requests" section that opens in place.

## Home

- [x] Events block: title "Events" with "See all", then Upcoming and My events pills.
- [x] Event card: date badge, start-time pill, share button, featured tag, price pill, host with picture, "near"
      area, when it is in words (today, tomorrow), a Join button.

## Discover

- [x] The city is written under the title on the Events tab.
- [x] Events tab: top-rated hosts, then an "Upcoming" sideways row of posters with "past events" beside it, then a
      grid of the eight categories and a Schedule button (ours is a filtered list).
- [x] Past events: All, Going and Past pills with Schedule, month headings, two columns, rating under each.
- [x] Schedule: every coming event as date, title, circle and time, with a button back to the feed.
- [x] The filter button on the Events tab searches events in place.
- [x] Plans deck: a tall card with no buttons under it (swipe, or tap for details).
- [x] Circles: the options button opens "create a circle", "this week in <city>" and category pills.
- [x] Search: "browse by area" tiles.

## Event page

- [x] Cover edge to edge with back and "more" on it (report sits inside "more").
- [x] A small "Event" tag with a share button, the title, then the host row.
- [x] "When" and "Where" side by side.
- [x] About with the skill, shortened with "read more"; the circle it is posted in; a Rules button.
- [x] The host's past events with their photos.
- [x] A Save button at the end; a fixed bar with price, ticket name, the action and a guidelines line.

## Create event

- [x] A first choice: new event, or copy a past one.
- [x] One long page instead of three steps, with a month calendar, start and end date and time, length pills and a
      preview of the schedule.
- [x] A skill for the event.

Kept different on purpose:

- The form asks for a category. Theirs shows no such field, but the category grid on the Events tab needs one.
- A ticket option can have a quantity. Theirs shows no such field; early-bird tickets need it.

## Chat

- [x] New message: title with Cancel, a search field, a small "new group" chip, a "people" heading, plain rows.
- [x] New group: name, rule, search among connections, round marks, a fixed "Create group (n)" button.

## Settings

- [x] "Verify my photo" card at the top; icons on the notification rows.
- [x] Help and support: report a child safety concern, suggest a feature, contact a moderator, email support.
- [x] A "request a refund" entry.
- [x] A Payments group: Meet plans, Boost me, manage subscription.

Notes:

- Help and support appears once `EXPO_PUBLIC_SUPPORT_EMAIL` is set; the owner has to provide the address.
- Their advertising link is their own promotion.

## Missing functions

- [x] Push: after sign-in the phone asks for permission and registers itself, and a tapped push opens its page.
      **Delivery to a real phone is not proven**: it needs an EAS project id, Firebase and a development build.
- [x] Email: the upcoming-events digest (every 10 days) and plan-reply emails. Needs a real SMTP provider to reach
      anyone.
- [x] Posts with video (up to one minute and 50 MB). Seen on the emulator: pick, post, poster, play. Their video
      player was not compared.
- [x] A link that opens the app from closed goes to the page it points to (seen on the emulator).
- [x] 1,000 live chat connections on one server (`live-load.e2e-spec.ts`): all connected in 11 s, one message reached
      everyone in 125 ms, the sign-out sweep took 137 ms. On a laptop with PGlite and an in-memory Redis: timing on
      real Postgres and Redis is still to be measured.
- [x] Photo verification: ten seconds in front of the camera, compared by our own server, verified tick.

## Meet (compared on 2026-12-22)

Studied on the live app before building, then compared with it again after building. The second pass found and
fixed: the Travel Mode sheet (badge, close button, offer card, city marks), no "Compare plans" link on the plan
pages, the stand-out "likes waiting" card missing from notifications, no Payments group in settings, the locked
profile viewers layout, the boost page's icon, headline and price note, and "Recently active" showing on my own
preview.

- [x] Card with no buttons under it, swipe hint, lower half with About, teach and learn, Message and report.
- [x] Header: Travel Mode, preferences, Plus, notifications; For you, Liked you and Boost me.
- [x] Travel Mode sheet and preferences sheet.
- [x] Liked you locked page; compare page, Plus page, Premium page; Boost me; profile viewers; preview.
- [x] The likes card in notifications; profile page buttons.
- [ ] Real purchases and "Restore Purchase" (needs store accounts).
- [x] Premium's games perk: no limit on challenges in circle chats.
- [x] Event compliments: ours are our own design (what theirs look like was never seen).

Kept different on purpose: ages show as a range, not the exact age; one mark for every skill chip.

Not compared (needs real actions on the reference account): a match, a message before matching, choosing a travel
city, a running boost, the paid lists.

## Trust and safety (compared on 2026-12-22)

- [x] The score on the own profile and on other people, its explanation, and scoring somebody.
- [x] Verified member, verified host, top-rated host and circle admin badges.
- [x] The verify screen with "Change profile photo", "Help and account options" and "Not now".
- [x] Reporting a post is one question instead of a list of reasons.
- [x] The "Founding member" and "Moderator" badges, in the order theirs have (2026-12-24).
- [x] The face check answers by itself (2026-12-24, ADR 0008).

Kept different on purpose: when our server is not sure, a person compares the photos, and the app says so. Not known, so
assumed: a host's score comes from the people at their events; founding members are the first 500 people who were let
in (`FOUNDING_MEMBERS`), and they keep the badge.

## Second full comparison (2026-12-22 to 23)

Looked at live and changed to match:

- [x] Home: circle posts and plans in the feed, event name on pictures and clips, the pinned post above "Global posts".
- [x] Post page with its comment box; a clip's page.
- [x] Plan page: picture, author card, when and where, comments on the plan, fixed bar.
- [x] Event page: reviews with "See all", clips, picture wall; paid by default when creating, host agreement, payout form with the bank or wallet's name.
- [x] Other people: plans, posts and comments, facts, report.
- [x] Discover, chat list, new message, circle page, saved, connections, settings, notifications, tickets, own profile and its options.
- [x] Add friends: one card for the own code, one for a friend's code, a dash in the middle, three days from the last copy or share.
- [x] Error and empty states, a "page not found" page, and a page with a way back after a crash (the crash page has
      not been seen on the emulator).

Compared with the captures of the real sign-up, not live:

- [x] Welcome, the two sign-up steps, the five onboarding steps, the question before sending, the waiting page.

Kept different on purpose or not possible yet:

- Add friends shares the code as text. A link that opens the app needs a domain (Phase 9).
- Sign-up: gender also offers "Other"; a picture is cropped while choosing it,
  not dragged afterwards; no promise of how many hours a review takes; a way to log out while waiting; the
  "Turn on notifications" offer appears once push can work (see above).
- Terms, Guidelines and Privacy are links once `EXPO_PUBLIC_SITE_URL` is set, plain text until then.
- Other people's profile keeps a fixed bar with Connect and Message, and a Save button; the chips have icons, not emojis.
- The date of birth cannot be changed after sign-up; the team corrects it.
- A plan's "..." opens a sheet with Save and Report; theirs reports at once.
- GIFs appear once there is a Giphy key.
- The skill of an event has a "No particular skill" chip.

Not compared, because it needs a real action on the reference account: confirming a report, the face check after
its first screen, the list of finished events to copy, and whether the events of
a request-to-join circle are shown to people outside it. Their sign-in page was never captured.

## Games and voice rooms (2026-12-23)

Studied live before building and compared again afterwards, side by side:

- [x] The "+" strip in a chat, the sheet "Challenge a friend", chess with its two clocks, a leaderboard.
- [x] The challenge card and the waiting screen with both faces.
- [x] The menu when holding a finger on a chat: Games, Mute, Delete chat; the "Hold for games" line.
- [x] The chat's header with the photo, and the safety note.
- [x] The Voice room tab of a circle, from outside.

**Not compared**, because it needs a move or a call against real people: every board, the end of a game and the lobby of a
group game. Those are our own design. The inside of a voice room was compared on 2026-12-24 (last section).

Kept different on purpose:

- Three names are ours because theirs are trademarks: Four in a Row, Word Tiles, Five in a Row. All pictures are ours.
- How many challenges are free is not written anywhere in the reference; ours are 10 a day in group and event chats.

Still missing:

- [ ] The sound of a voice room (LiveKit account and a build of our own).
- [ ] The sound of a call (same reason). The call itself is built: ringing, answering, missed.
- [x] "Starter" and "Plan" in the "+" strip of a chat between two people; GIFs (with a key) and video messages.
- [x] No group chat in circles, and the tabs Posts, Events, Voice room, About.

## Thrift, growth and the third comparison (2026-12-23)

Studied live before building, compared live again after building:

- [x] Thrift: the tab, selling, my listings, the safety note. **Not compared:** somebody else's listing (nothing was for sale
      in the city on either day).
- [x] Promos, the recap, "Invite one friend", the page that asks for help with advertising, the privacy switches.
- [x] Home, all four Discover tabs, the plan page, the event page, Meet, the profile, Settings, the create menu, the post
      composer, notifications, the chat list and a conversation.

What that changed in ours: the notifications page (pictures, tags, the tab bar under it), the Circles tab (filters on top,
"Your circles", "Suggested for you", one column), the post card in the feed (circle first, then the author), the composer,
the chat list (short ages, "Missed call"), the message box, friends' activity, link cards.

Different, and known:

- [x] One circle per city that everybody is in, the only one with a chat: built on 2026-12-24 as the Lounge.
- [x] Events without a host: a free games night in every city each Thursday (`GAMES_NIGHT_ENABLED`).
- The composer also offers a video, the choice of a circle and "Show in other cities"; settings also list compliments.
- The Instagram flow for a featured event is a line to support.

## Fourth comparison, side by side (2026-12-24)

- [x] The Lounge: made for every city, everybody is in it, with the only circle chat.
- [x] The weekly event without a host, on Home, in Discover and on its page.
- [x] "Your activity": four numbers, whom I write with most, my circles. Ours also has liked posts and plans I asked to join.
- [x] Settings from top to bottom. New in ours because of it: "Messages before a match"; hiding "active" works both ways.
- [x] Editing a circle; admins of a circle; removing people; signing out everywhere. **Not compared:** the circle screens, because
      in the reference one needs a circle of one's own for them.

## The owner's side of posts, plans and the games night (2026-12-24)

With the owner's permission one post and one plan were made in the reference, looked at from every side and deleted again.

- [x] The games night: Tier 1 members only, "Request ticket", approval, 30 seats. Theirs says a host approves although it has none;
      ours lets people in by itself, in the order they asked.
- [x] A post of one's own: the options in the middle of the screen, a small dialog to edit it, "Edited" beside the name, the list of
      earlier versions, deleting it with "Cancel" first. With comments under it, a deleted post stays without its author.
- [x] A plan of one's own: "Change picture" on the picture, closing it for answers, starting the group, sending it to a friend, no bar
      at the bottom, and only "Delete" in the options. The page to edit a plan is gone from ours: theirs has none.
- [x] "My content": a list each for plans and posts, with numbers, the date, a way to delete, and words when there is nothing.
- [x] A new plan is for everybody in the city until "Friends only" is switched on.

Different, and known:

- Tapping one of my posts in "My content" opens it. Theirs does nothing.
- A plan can be opened again after closing it. Whether theirs can was not tried.
- Their list of plans named a circle under a plan that was made outside any circle. Ours names the city there.
- What "Create plan group" does in theirs with people waiting was not seen: the plan had no answers. Ours opens the list of people
  who asked, and turns into the group's chat once somebody is in.

## Creating a circle, the voice room inside, circles led (2026-12-24)

With the owner's permission a voice room was entered and left again in the reference, and one test circle was sent for review.

- [x] Creating a circle: three steps with their bars and names, the limits under each field, one category, "Not about a specific
      skill" above the skills, the cover with its frame, "Show my name", what is still missing beside a button that waits, and the
      page after sending.
- [x] The voice room as a page of its own: who is in it and who is the host, the time left of one hour, microphone, loudspeaker and
      leaving at the bottom; made small it is a card that floats over the other pages.
- [x] A profile shows how many circles somebody leads and lists them, unless they chose not to be named.

Different, and known:

- A circle that waits for review opens for its creator in ours, with a line that says so. Theirs lists it, but opening it says
  "Can't open this community".
- In a chat the voice card sits under the title, where it covers neither the quick answers nor the message box.

**Not compared:** the pages to edit a circle, its members and its settings, and deleting it. The test circle was still in review at
the end of the day, and until it is approved the reference does not open any of them.
