# ADR 0008: Checking a face without a person

Status: **decided and built (2026-12-24)**. To be tried with real faces on real phones before launch.

## Context

The verified tick needs somebody to compare a new picture with the main photo. Until now that was a moderator, for
every check. With 100,000 members this does not work, and the reference app seems to do it by itself.

## Options

| Option                                             | For                                          | Against                                                                                                  |
| -------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| A cloud service (Rekognition, Azure, FaceTec)      | Best against fakes, nothing to run           | An account and a bill per check; faces of our members leave our servers; Azure only after an application |
| On the phone                                       | Pictures never leave the phone               | The phone decides about itself: whoever changes the app is verified                                      |
| **On our own server, with an open model** (chosen) | No account, no cost per check, pictures stay | Some 400 MB of memory while in use; weaker against good fakes; we carry the model                        |

## Decision

- The app shows five prompts, a new order each time: straight ahead, three turns (both sides always occur), straight ahead.
  One picture each, about ten seconds. The server chose the order and knows it.
- `@vladmandic/face-api` (MIT) with the models that ship with it finds the faces and describes them; the models for
  recognition come from dlib (public domain). It runs on WebAssembly in a worker thread, so it needs no native
  build and requests are never held up. Nothing is fetched at run time and nothing leaves the server.
- **The computer only says yes, or "once more".** Same person and all prompts followed: tick. No face, several faces or
  a prompt missed: try again. Everything else waits for a person in the admin panel, with the measured difference next
  to the pictures. After a person has said no, or has taken a tick away, a person decides the next check as well. A "no"
  always comes from a person, because such a model is wrong more often for women and for some
  ethnic groups than for others.
- The pictures are deleted once it is decided. The numbers that describe a face are never stored.
- `FACE_CHECKS=people` switches the comparing off; every check then goes to the admin panel.

## What was measured

Only with the demonstration pictures of two open libraries: 23 pictures of one man against 85 other people.

| Library                           | Different people taken for the same | Same person recognised                 |
| --------------------------------- | ----------------------------------- | -------------------------------------- |
| `@vladmandic/human`               | none                                | 29%, too few to be useful              |
| `@vladmandic/face-api`, limit 0.5 | none in 1,320 pairs (closest 0.52)  | about 80%, many of them 50 pixels wide |

The usual limit of this model is 0.6. A tick should be surer than that, so it is 0.5; whoever lands above it is looked at
by a person. One check took 5 to 8 seconds on a laptop, one after the other on each server.

## Known limits

- Somebody holding up a second phone with a video made for this very order, or a live deepfake, can pass. The prompts stop a
  photo, a printed picture and an old recording. If fakes become a problem, a service with real liveness detection fits
  behind the same port (`infrastructure/faces/face-reader.ts`).
- The sample was small and not of people from Pakistan. Watch how many checks reach the admin panel and how many
  automatic ticks get reported, and adjust the limits in `modules/trust/face-rules.ts`.
- The library is finished rather than maintained. Its version is pinned.
- Faces are sensitive data: the privacy policy has to name this check before launch (`docs/STORE-SUBMISSION.md`).
