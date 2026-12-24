/**
 * A tap on a choice, with a limit. With a limit of one the tap replaces; otherwise it adds or
 * removes, and a tap beyond the limit changes nothing.
 */
export function toggleChoice(selected: string[], id: string, max: number): string[] {
  if (max === 1) return [id];
  if (selected.includes(id)) return selected.filter((x) => x !== id);
  return selected.length < max ? [...selected, id] : selected;
}
