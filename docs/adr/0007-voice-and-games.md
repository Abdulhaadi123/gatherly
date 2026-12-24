# ADR 0007: Voice rooms and games

Status: **decided and built (2026-12-23)**. Games are finished; voice rooms have no sound until the LiveKit
account and a build of our own exist. Owner to confirm the voice provider.

## Context

Each circle has a voice room (up to 10 people) and the chat offers 11 two-player games plus two group games.

## Decision: games

- **All thirteen are built in house**, as plain rules in `apps/api/src/modules/games/rules/`: one file per game, no
  database and no network in them, so each is tested by itself. No third-party game SDK: it would bring its own
  accounts, fees and look, and most have no turn-based version of these games.
- **The server decides everything.** A phone sends what its player wants to do and gets back only what that player may
  see. The word in Hangman, the letters of the other player and the answers of a quiz never leave the server early.
- **8-Ball Pool, Bullseye and Knockout** are simulated on the server too (`rules/physics.ts`). The phone receives the
  path of the shot and plays it back, so both people see the same thing.
- **State lives in Postgres, not Redis** (changed from the first plan). A move locks its own row, so two taps at the
  same moment are served one after the other on any number of servers, and a restart loses nothing. A game changes
  every few seconds, which a row update handles easily.
- Names that are trademarks are our own: Four in a Row, Word Tiles, Five in a Row.

## Decision: voice

- **LiveKit**, behind `VoiceProvider` (`VOICE_PROVIDER=none|demo|livekit`). It is open source, so the cloud account can
  later be replaced by our own server without changing the app.
- Who may be in a room, who is in it, and who is muted or taken out is kept by us. LiveKit only gets a room name, a
  user id and the display name.
- `demo` runs the rooms without sound, for development. Production refuses it.
- A talk ends after one hour, as in the reference (2026-12-24). It also puts a limit on what a forgotten room can cost.

## Still needed for sound

1. A LiveKit project: URL, API key, API secret.
2. `@livekit/react-native` in the app, connected in `apps/mobile/src/features/voice/audio.ts` (the only place). It is
   native code, which Expo Go cannot load, so it also needs a build of our own.
3. A cost check with real use: LiveKit charges by participant minutes.
