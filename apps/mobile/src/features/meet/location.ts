import { currentPosition } from '@/lib/location';
import { sendLocation } from './queries';

/** Sends where I roughly am, for distances on Meet. False when the phone does not allow it. */
export async function shareLocation(ask: boolean): Promise<boolean> {
  const position = await currentPosition(ask);
  if (!position) return false;
  await sendLocation(position);
  return true;
}
