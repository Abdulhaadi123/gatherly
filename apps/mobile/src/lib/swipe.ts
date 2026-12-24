/** How far (points) or how fast (points per millisecond) a card must be dragged to count. */
const DISTANCE = 120;
const SPEED = 0.8;
const FLICK_DISTANCE = 40;

/** What a released drag means: 1 towards the end of the line (yes), -1 the other way, or nothing. */
export function swipeDirection(distance: number, speed: number): 1 | -1 | null {
  const far = Math.abs(distance) >= DISTANCE;
  const flicked =
    Math.abs(distance) >= FLICK_DISTANCE &&
    Math.abs(speed) >= SPEED &&
    Math.sign(speed) === Math.sign(distance);
  if (!far && !flicked) return null;
  return distance > 0 ? 1 : -1;
}
