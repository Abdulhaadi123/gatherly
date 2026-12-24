/**
 * Rows that were loaded by id, in the order their ids were found in. What is gone by now is left out.
 *
 * Lists are read in two steps: first only which ids are on the page, then what belongs to them. In one
 * step the database would collect the pictures, circles and tickets of every row that matches before
 * it sorts and keeps twenty.
 */
export function inOrder<T extends { id: string }>(ids: string[], rows: T[]): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}
