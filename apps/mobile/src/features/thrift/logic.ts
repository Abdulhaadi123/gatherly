import type { Picture } from '@/features/media/upload';
import { toMinor } from '@/lib/money';

/** The same limits as on the server, in paisa. */
export const MIN_PRICE_MINOR = 30_000;
const MAX_PRICE_MINOR = 1_000_000_000;
export const MAX_TITLE = 80;
const MIN_TITLE = 3;

/** The item as it can be sent, or null while something is missing. */
export function readyToSell(draft: { title: string; price: string; photo: Picture | null }) {
  const title = draft.title.trim();
  const priceMinor = toMinor(draft.price);
  if (!draft.photo || title.length < MIN_TITLE || priceMinor === null) return null;
  if (priceMinor < MIN_PRICE_MINOR || priceMinor > MAX_PRICE_MINOR) return null;
  return { title, priceMinor, photo: draft.photo };
}
