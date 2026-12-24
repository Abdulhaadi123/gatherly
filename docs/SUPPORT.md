# Support and moderation

How the team answers members and decides about reports. The tools are in the admin panel; every decision there is written
to the audit log with the name of whoever made it.

## Who does what

| Role          | Sees and does                                                                          |
| ------------- | -------------------------------------------------------------------------------------- |
| `SUPPORT`     | Finds members, reads their state, decides on name and gender changes                   |
| `MODERATOR`   | New profiles, circles, listings, reports, face checks, appeals; warns, mutes, suspends |
| `FINANCE`     | Checks payments, refunds, payouts, memberships                                         |
| `ADMIN`       | All of the above, and growth                                                           |
| `SUPER_ADMIN` | Everything, and other admins                                                           |

Give people the smallest role that lets them work. Whoever checks a payment should not be the one who sends the payout.

## Every day

The **Queue** page counts what waits. In this order, with the longest wait we accept:

1. Reports about safety (harassment, threats, minors): **the same day, within 24 hours at most**. Google Play and the
   App Store require it.
2. Payments and refunds: one working day. Somebody is waiting for a ticket or for their money.
3. New profiles: one working day. Nobody can use the app before.
4. Face checks, circles, things to sell, name changes: two working days.
5. Appeals: three working days, **by somebody else** than the person who decided first.

## Deciding on a report

1. Look at the content, then at the person: earlier warnings, other open reports, how old the account is.
2. Decide by the community guidelines (`site/pages/guidelines.html`), not by taste.
3. Take the mildest step that stops it:

| What happened                                                           | First time                                   | Again           |
| ----------------------------------------------------------------------- | -------------------------------------------- | --------------- |
| Rude, off topic, advertising                                            | remove, warn                                 | mute 7 days     |
| Insults, unwanted sexual messages                                       | remove, mute 7 days                          | suspend 30 days |
| Hatred, threats, sharing private information                            | suspend 30 days                              | ban             |
| Scam, false identity                                                    | ban                                          |                 |
| Sexual content about minors, planning violence, selling drugs or people | ban at once, tell the owner, keep everything |                 |

4. The reason you type is shown to the person. Write what they did and which rule it broke; never who reported them.

## Deciding on a face check

Our server gives the tick by itself when it is sure. What you see under Face checks is what it was not sure about: the profile
photo, five pictures from the check, and how different the faces are (up to 0.5 it would have said yes; above 0.6 it is
usually somebody else, but light, a beard or a scarf do that too).

1. Look at the faces, not at the number. Is it the same person?
2. Do they turn their head from picture to picture? The same picture five times is a photo held in front of the camera.
3. Not sure: turn it down with a kind reason ("Please try again in better light"). They can do it again at once, and it
   comes to you again.

Somebody reports a profile with a tick as false: open the person, "Take the verified tick away", and say why.

## Answering a member

Mail comes to the support address (`EXPO_PUBLIC_SUPPORT_EMAIL`). Answer within two working days, in the language they wrote in.

- **Check who writes** before you say anything about an account: they must write from the account's address. Otherwise ask
  them to write from there. Never confirm that an address has an account.
- Never ask for a password, a code or a card number, and never change an email address because a letter asks for it.
- What a member told you stays out of chats and tickets that others can read.

| They write                   | Do                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "My ticket has not come"     | Payments → find the transfer reference. Not there: ask for a picture of the receipt.                                                                    |
| "The host cancelled"         | Refunds → is one open? It is made by itself; they enter where to send it under Settings → Refunds.                                                      |
| "Delete my account"          | From their address: it is their right. The app does it under Settings. Without the app: check who writes, have the owner do it, confirm within 30 days. |
| "What do you know about me?" | The same check, then the owner sends a copy within 30 days.                                                                                             |
| "I was banned for nothing"   | They ask for another look on the screen that told them. Do not discuss it by mail.                                                                      |
| "I am afraid of somebody"    | Safety first: advise calling the police (15). Report it yourself with the highest priority.                                                             |

## Every week

Read through the week's bans with a second person, look at who has more than three reports, and tell development what members
asked for more than twice.
