/** What the server sends of a shot: the points where something changed its course. */
export interface Replay {
  friction: number;
  /** [body, seconds, x, y, speed x, speed y] in order of time. */
  course: number[][];
  gone: { id: number; at: number }[];
  seconds: number;
}
export interface Spot {
  id: number;
  x: number;
  y: number;
}

/** The way of one body: where it lay, its changes of course, and when it left the table. */
export interface Track {
  id: number;
  x: number;
  y: number;
  course: number[][];
  gone: number | null;
}

export const tracksOf = (before: Spot[], replay: Replay): Track[] =>
  before.map(({ id, x, y }) => ({
    id,
    x,
    y,
    course: replay.course.filter((c) => c[0] === id),
    gone: replay.gone.find((g) => g.id === id)?.at ?? null,
  }));

/**
 * Where a body is `at` seconds into the shot. Between two changes of course it goes straight and
 * slows down evenly, exactly as the server worked it out. Runs on the UI thread, once per frame.
 */
export function placeAt(
  track: Track,
  friction: number,
  at: number,
): { x: number; y: number; visible: boolean } {
  'worklet';
  const visible = track.gone === null || at < track.gone;
  let leg: number[] | null = null;
  for (const c of track.course) {
    if (c[1]! > at) break;
    leg = c;
  }
  if (!leg) return { x: track.x, y: track.y, visible };
  const [, from, x, y, vx, vy] = leg as [number, number, number, number, number, number];
  const speed = Math.sqrt(vx * vx + vy * vy);
  if (speed === 0) return { x, y, visible };
  const moving = Math.min(at - from, speed / friction);
  const way = speed * moving - (friction * moving * moving) / 2;
  return { x: x + (vx / speed) * way, y: y + (vy / speed) * way, visible };
}

export interface Aim {
  dx: number;
  dy: number;
  /** 0 to 1. */
  power: number;
}

/** Pulling back like a slingshot: the shot goes the other way, harder the further it is pulled. */
export function aimFrom(pullX: number, pullY: number, full: number): Aim | null {
  'worklet';
  const length = Math.sqrt(pullX * pullX + pullY * pullY);
  const power = Math.min(1, length / full);
  if (power < 0.05) return null;
  return { dx: -pullX / length, dy: -pullY / length, power };
}
