# ADR 0007: Voice rooms and games (OPEN)

Status: **open, decide before Phase 7**

## Context

Each circle has a voice room (up to 10 people) and the chat offers 11 two-player games plus two group games.

## Direction

- **Voice:** use a managed WebRTC media service (LiveKit or Agora class) instead of building a media
  server. Only the room record (`voice_rooms`) and access tokens live in our system.
- **Games:** real-time turn-based state is held in Redis while a game runs and written to
  `game_sessions`, `game_players`, `game_stats` when it ends. Simple turn games (Connect Four, Hangman,
  Dots and Boxes, Chess, Sequence, Ludo) are built in-house; heavy ones (8-Ball Pool, Scrabble, Draw & Guess)
  may use a third-party game SDK. Each game ships as its own release so the schedule never blocks on all 13.

## Needed first

A second study of the reference app's voice room and games (we only saw the entry screens), and a cost
check for the voice provider.
