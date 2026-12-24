import { useTranslation } from 'react-i18next';
import type { EventCard } from './queries';

/** Who is written under an event. One that the app put up by itself has no person behind it. */
export function useHost(event: Pick<EventCard, 'host' | 'isHostless'>) {
  const { t } = useTranslation();
  if (event.host || !event.isHostless) return event.host;
  return { id: null, displayName: t('events.byTheApp'), photoUrl: null, isPhotoVerified: false };
}
