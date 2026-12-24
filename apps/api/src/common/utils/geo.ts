export interface Point {
  latitude: number;
  longitude: number;
}

/** Two decimals is about a kilometre: near enough to say "3 km away", too rough to find a door. */
export const roughly = (value: number) => Math.round(value * 100) / 100;

/** Whole kilometres between two points over the earth's surface, never less than 1. */
export function kilometresBetween(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const lat = rad(b.latitude - a.latitude);
  const lng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(lat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(lng / 2) ** 2;
  return Math.max(1, Math.round(2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))));
}
