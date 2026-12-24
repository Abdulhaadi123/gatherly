import { z } from 'zod';

/** Something round that slides on a flat surface. All bodies weigh the same. */
export interface Body {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface World {
  radius: number;
  /** Speed lost per second. */
  friction: number;
  /** How much speed survives a collision, 0 to 1. */
  bounce: number;
  /** Turns a body back at a wall; true when it did. */
  walls?(body: Body): boolean;
  /** True once a body has fallen in a pocket or off the edge. */
  leaves(body: Body): boolean;
}

/**
 * What the app needs to replay a shot, instead of hundreds of frames: a new line each time a body
 * changes course. Between two lines it moves straight and slows down by `friction`, so the phone
 * works out every frame by itself.
 */
export const replaySchema = z.object({
  friction: z.number(),
  /** [body, seconds, x, y, speed x, speed y] in order of time. */
  course: z.array(z.array(z.number())),
  /** Bodies that left, and when. */
  gone: z.array(z.object({ id: z.number().int(), at: z.number() })),
  seconds: z.number(),
});
export type Replay = z.infer<typeof replaySchema>;

export interface Shot {
  bodies: Body[];
  replay: Replay;
  /** Who touched whom, in order. */
  hits: [number, number][];
}

const STEP = 1 / 480;
const LONGEST_S = 14;
const round = (n: number) => Math.round(n * 1000) / 1000;

/** Lets everything roll until it lies still. The bodies given are not changed. */
export function roll(start: readonly Body[], world: World): Shot {
  let bodies = start.map((b) => ({ ...b }));
  const hits: [number, number][] = [];
  const replay: Replay = { friction: world.friction, course: [], gone: [], seconds: 0 };
  const note = (b: Body, t: number) =>
    replay.course.push([b.id, t, b.x, b.y, b.vx, b.vy].map(round));
  const moves = (b: Body) => b.vx !== 0 || b.vy !== 0;
  for (const b of bodies) if (moves(b)) note(b, 0);

  const reach = (world.radius * 2) ** 2;
  let t = 0;
  for (; t < LONGEST_S && bodies.some(moves); t += STEP) {
    for (const b of bodies) {
      const speed = Math.hypot(b.vx, b.vy);
      if (speed === 0) continue;
      const slower = Math.max(0, speed - world.friction * STEP);
      // Exactly the path the phone draws: the average speed of this step.
      const way = ((speed + slower) / 2) * STEP;
      b.x += (b.vx / speed) * way;
      b.y += (b.vy / speed) * way;
      b.vx *= slower / speed;
      b.vy *= slower / speed;
    }
    const changed = new Set<Body>();
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i]!;
        const b = bodies[j]!;
        if (!moves(a) && !moves(b)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const square = dx * dx + dy * dy;
        if (square >= reach || square === 0) continue;
        const distance = Math.sqrt(square);
        const nx = dx / distance;
        const ny = dy / distance;
        const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (closing <= 0) continue;
        const push = ((1 + world.bounce) / 2) * closing;
        a.vx -= push * nx;
        a.vy -= push * ny;
        b.vx += push * nx;
        b.vy += push * ny;
        const overlap = (world.radius * 2 - distance) / 2;
        a.x -= overlap * nx;
        a.y -= overlap * ny;
        b.x += overlap * nx;
        b.y += overlap * ny;
        hits.push([a.id, b.id]);
        changed.add(a).add(b);
      }
    }
    for (const b of bodies) if (moves(b) && world.walls?.(b)) changed.add(b);
    const at = t + STEP;
    for (const b of changed) note(b, at);
    const left = bodies.filter((b) => moves(b) && world.leaves(b));
    if (left.length > 0) {
      for (const b of left) replay.gone.push({ id: b.id, at: round(at) });
      bodies = bodies.filter((b) => !left.includes(b));
    }
  }
  replay.seconds = round(t);
  return {
    bodies: bodies.map((b) => ({ id: b.id, x: round(b.x), y: round(b.y), vx: 0, vy: 0 })),
    replay,
    hits,
  };
}

/** How someone flicks: a direction (any length) and a strength from 0 to 1. */
export const flick = {
  dx: z.number().min(-1000).max(1000),
  dy: z.number().min(-1000).max(1000),
  power: z.number().min(0.03).max(1),
};

/** The speed a flick gives, or null when it points nowhere. */
export function launch(
  { dx, dy, power }: { dx: number; dy: number; power: number },
  fastest: number,
): { vx: number; vy: number } | null {
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return null;
  const speed = power * fastest;
  return { vx: (dx / length) * speed, vy: (dy / length) * speed };
}
