interface Point {
  latitude: number;
  longitude: number;
}

/** Farther than this from every city we know, none of them is "yours". */
const REACH_KM = 120;
const KM_PER_DEGREE = 111;

/** The closest city to where someone is, or null when none is near. */
export function nearestCity<T extends { latitude: number | null; longitude: number | null }>(
  cities: readonly T[],
  here: Point,
): T | null {
  let best: { city: T; km: number } | null = null;
  for (const city of cities) {
    if (city.latitude === null || city.longitude === null) continue;
    // Flat-earth distance: exact enough to tell cities apart, and much shorter.
    const north = city.latitude - here.latitude;
    const east = (city.longitude - here.longitude) * Math.cos((here.latitude * Math.PI) / 180);
    const km = Math.hypot(north, east) * KM_PER_DEGREE;
    if (km <= REACH_KM && (!best || km < best.km)) best = { city, km };
  }
  return best?.city ?? null;
}
