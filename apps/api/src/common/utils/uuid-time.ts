/**
 * The smallest UUID v7 made at a moment. Ids carry their time, so "older than" is a range on the
 * primary key and needs no index on a date column.
 */
export function uuidAt(at: Date): string {
  const time = at.getTime().toString(16).padStart(12, '0');
  return `${time.slice(0, 8)}-${time.slice(8)}-7000-8000-000000000000`;
}
