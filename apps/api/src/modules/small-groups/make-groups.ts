export interface Candidate {
  id: string;
  bornAt: number;
}

export const GROUP_SIZE = 7;
/** Fewer than this is not a group; they wait for the next time. */
export const MIN_GROUP = 4;
/** Nobody more than this many years from the youngest of their group. */
const MAX_AGE_GAP_MS = 6 * 365.25 * 86_400_000;

/**
 * Neighbours in age, about seven at a time, never two people where one blocked the other. Whoever
 * does not fit moves on to the next group.
 */
export function makeGroups(people: Candidate[], blocks: [string, string][]): string[][] {
  const apart = new Map<string, Set<string>>();
  for (const [a, b] of blocks) {
    apart.set(a, (apart.get(a) ?? new Set()).add(b));
    apart.set(b, (apart.get(b) ?? new Set()).add(a));
  }
  let waiting = [...people].sort((a, b) => a.bornAt - b.bornAt || (a.id < b.id ? -1 : 1));
  const groups: string[][] = [];
  while (waiting.length >= MIN_GROUP) {
    const first = waiting[0]!;
    // 8, 9 or 10 people make two groups of at least four rather than one of seven and leftovers.
    const size =
      waiting.length > GROUP_SIZE && waiting.length < GROUP_SIZE + MIN_GROUP
        ? Math.ceil(waiting.length / 2)
        : GROUP_SIZE;
    const group: Candidate[] = [];
    for (const person of waiting) {
      if (group.length === size) break;
      if (person.bornAt - first.bornAt > MAX_AGE_GAP_MS) break;
      if (group.some((member) => apart.get(member.id)?.has(person.id))) continue;
      group.push(person);
    }
    if (group.length >= MIN_GROUP) {
      groups.push(group.map((p) => p.id));
      const taken = new Set(group.map((p) => p.id));
      waiting = waiting.filter((p) => !taken.has(p.id));
    } else waiting = waiting.slice(1);
  }
  return groups;
}
