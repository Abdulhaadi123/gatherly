import { type Face, faceDistance } from '../../infrastructure/faces/face-reader.js';
import type { FaceCheckProblem } from '../../generated/prisma/enums.js';

/** What the app asks for, one picture each. Left and right are the person's own. */
export const FACE_MOVES = ['front', 'left', 'right'] as const;
export type FaceMove = (typeof FACE_MOVES)[number];

/** Turns between the first and the last look straight ahead. */
const TURNS = 3;

/** Below this two pictures show the same person. The usual limit is 0.6; a tick should be surer. */
const SAME_PERSON = 0.5;
/** Within one check only the head turns, which changes a face more than a new day does. */
const SAME_VISIT = 0.65;
/** How far a head has to turn (see `Face.turn`), and how straight "straight ahead" is. */
const TURNED = 0.12;
const STRAIGHT = 0.25;
/** A face this narrow, as a part of the picture, is too far away. */
const SMALLEST = 0.15;
/** A second face at least this big next to the first makes it unclear who is meant. */
const COMPANION = 0.5;

/**
 * Straight, three turns in an order nobody can know before, straight again. Both sides always occur:
 * a flat picture held in front of the camera cannot turn, and a recording turns at the wrong moment.
 */
export function newMoves(random: () => number = Math.random): FaceMove[] {
  const turns = Array.from({ length: TURNS }, (): FaceMove => (random() < 0.5 ? 'left' : 'right'));
  if (new Set(turns).size === 1) {
    const at = Math.min(TURNS - 1, Math.floor(random() * TURNS));
    turns[at] = turns[at] === 'left' ? 'right' : 'left';
  }
  return ['front', ...turns, 'front'];
}

export type FaceVerdict =
  | { result: 'same'; distance: number }
  /** Something the person can do better at once. */
  | { result: 'again'; problem: FaceCheckProblem }
  /** Not for a computer to decide: somebody looks at the pictures. */
  | { result: 'unsure'; distance: number | null };

const inCompany = ([first, second]: Face[]) =>
  !!first && !!second && second.size >= first.size * COMPANION;

/**
 * Compares the pictures of one check with the main photo. It says yes or "once more" by itself; a no
 * always comes from a person, because such a comparison is wrong more often for some people than others.
 */
export function judgeFaces(
  moves: readonly FaceMove[],
  frames: readonly Face[][],
  main: Face[],
): FaceVerdict {
  const faces: Face[] = [];
  for (const frame of frames) {
    const [face] = frame;
    if (!face || face.size < SMALLEST) return { result: 'again', problem: 'NO_FACE' };
    if (inCompany(frame)) return { result: 'again', problem: 'MANY_FACES' };
    faces.push(face);
  }
  if (faces.length !== moves.length) return { result: 'again', problem: 'NO_FACE' };

  const straight = faces.filter((_, at) => moves[at] === 'front');
  if (straight.length === 0 || straight.some((face) => Math.abs(face.turn) > STRAIGHT))
    return { result: 'again', problem: 'MOVES_MISSED' };
  const middle = straight.reduce((sum, face) => sum + face.turn, 0) / straight.length;
  /** Above 0: turned to the side that was asked for. */
  const turns = faces.flatMap((face, at) => {
    if (moves[at] === 'front') return [];
    return [(face.turn - middle) * (moves[at] === 'left' ? 1 : -1)];
  });
  const mirrored = turns.every((turn) => turn <= -TURNED);
  if (!mirrored && turns.some((turn) => turn < TURNED))
    return { result: 'again', problem: 'MOVES_MISSED' };

  const [photo] = main;
  if (!photo || inCompany(main)) return { result: 'unsure', distance: null };
  const distance = Math.max(...straight.map((face) => faceDistance(face, photo)));
  const oneVisitor = faces.every((face) => faceDistance(face, straight[0]!) <= SAME_VISIT);
  // Every turn the wrong way round is a camera that mirrors, or somebody trying their luck.
  if (mirrored || !oneVisitor || distance > SAME_PERSON) return { result: 'unsure', distance };
  return { result: 'same', distance };
}
