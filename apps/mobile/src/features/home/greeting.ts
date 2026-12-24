export type PartOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

/** Which greeting fits the hour on the person's phone (0 to 23). */
export function partOfDay(hour: number): PartOfDay {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  return hour >= 17 && hour < 22 ? 'evening' : 'night';
}

/** The name a greeting uses: the first word of the display name. */
export const firstName = (displayName: string) => displayName.trim().split(/\s+/)[0] ?? '';
