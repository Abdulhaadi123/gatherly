/**
 * The score shown under somebody's name. A host who has been reviewed is scored by the people who came
 * to their events; everybody else by the scores members give from the profile.
 */
export function trustOf(user: {
  trustScore: unknown;
  trustCount: number;
  hostRatingAvg: unknown;
  hostRatingCount: number;
}): { average: number; count: number; fromEvents: boolean } {
  return user.hostRatingCount > 0
    ? { average: Number(user.hostRatingAvg), count: user.hostRatingCount, fromEvents: true }
    : { average: Number(user.trustScore), count: user.trustCount, fromEvents: false };
}
