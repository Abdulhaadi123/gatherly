# Circle Space: feature list (Gatherly scope ke liye)

Source: Android app, emulator par khud dekhi, 15 December 2026. Sirf dekha gaya: koi swipe, message, RSVP, post ya payment nahi ki.

## 1. Signup aur profile

- Google ya naam + email se signup, 2 steps. Signup screen ke mutabiq profile review ho kar approve hoti hai.
- Profile: photo, city, age range, interests, "I can teach", profile completion %, meetups / plans / communities ki ginti.
- Trust score (5 mein se), photo verification tick, add friends, connection requests, block list.

## 2. Bottom tabs: Home, Discover, Meet, Chat, Profile

### Home

- Friends aur communities ke suggestions, upcoming / my events.
- Post feed (Recommended / Latest): like, comment, share, image aur GIF comment, anonymous comment.

### Create (+ button)

Plan, Event, Community, Post, Sell something.

### Discover

- **Plans:** chai, walk, board games jese chhote meetups.
- **Events:** top-rated hosts (rating), 8 categories, upcoming / going / past, schedule, save, share.
- **Circles:** join ya request to join. Circle page: Main, Posts, Events, Voice room, About, "Run by".
- **Thrift:** cheezen bechne ka marketplace, "My listings".
- Search, filters, tickets (Going / Hosting / Past).

### Meet (dating app jesa)

- Swipe right = like, dono taraf se ho to match aur chat.
- "Liked you", filters, "Show me on Meet" on/off.

### Chat

- People, Circles, Events ke alag tabs.
- Settings ke mutabiq: read receipts, active status, @all mentions.

## 3. Events (detail)

Form: cover photo, naam, date/time, area (sab ko dikhta hai), exact venue (RSVP ke baad), community, description, skill, co-hosts (max 5), Everyone / Men only / Women only, registration deadline, RSVP limit, host approval, paid ticket, Host Code of Conduct.

Event page: rules, event chat, photo wall (event ke baad), auto-generated community game nights, "Tier 1 members only" events.

## 4. Kamaai (Pakistan mein jo price dikhi)

| Cheez                    | Price              | Kis se payment                                      |
| ------------------------ | ------------------ | --------------------------------------------------- |
| Meet Plus weekly         | Rs 500             | Google Play                                         |
| Meet Plus monthly        | Rs 1,000           | Google Play                                         |
| Profile boost, 24 ghante | Rs 1,500           | Profile boost screen par "one-time payment"         |
| Paid event tickets       | host tay karta hai | "Circle Space handles payment" (tareeqa nahi dekha) |

- Meet Plus: zyada right swipes (80+ roz), profile viewers, "liked you" (sirf monthly).
- Settings mein event refund request ka form hai.
- Website (for hosts) ke mutabiq Circle Space apna cut nahi leta, partner cafe apna hissa leta hai.

## 5. Notifications aur settings

Push categories: messages, @all, connections, communities, events, games, recommendations. Email: upcoming events, plan replies. Dark mode, language, small-group activities (~7 log), weekly city recap.

## 6. Admin panel (andaza, app mein nazar nahi aata)

Profile approval, photo verification, reports aur bans, community aur event moderation, payments, refunds, host payouts, featured events.

## Jo verify NAHI hua

- RSVP aur ticket checkout ka tareeqa.
- Kisi chat ke andar ki screen, calls, voice room, games.
- Plan, community aur listing banane ke forms.
- Approval mein kitna waqt lagta hai aur approval se pehle kya band rehta hai.
- iOS app.

## Scope aur timeline (mera rough andaza, team ke hisaab se badlein)

4-5 logon ki team, Flutter ya React Native + backend + admin panel.

| Phase | Kya shamil                                                                                                        | Andaza      |
| ----- | ----------------------------------------------------------------------------------------------------------------- | ----------- |
| 1     | Signup + approval, profile, circles, plans, events + paid tickets, chat, feed, notifications, block/report, admin | 4-5 mahine  |
| 2     | Meet (swipe/match), Meet Plus, boost, trust score, photo verification                                             | +2 mahine   |
| 3     | Voice room, games, thrift marketplace                                                                             | +2-3 mahine |

Note: features le sakte hain, lekin design, text aur branding apni honi chahiye. "Gatherly" naam pehle se dusri apps use karti hain.
