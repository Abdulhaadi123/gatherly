import { useTranslation } from 'react-i18next';
import { parseDay } from './logic';

const LOOKS = {
  /** "Saturday" */
  weekday: { weekday: 'long' },
  /** "Sat, 26 Dec" */
  short: { weekday: 'short', day: 'numeric', month: 'short' },
  /** "Saturday, 26 Dec" */
  full: { weekday: 'long', day: 'numeric', month: 'short' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/** Words the day of a plan in the app's language; a plan without one says "Any day". */
export function usePlanDay(look: keyof typeof LOOKS): (day: string | null) => string {
  const { t, i18n } = useTranslation();
  return (day) =>
    day ? parseDay(day).toLocaleDateString(i18n.language, LOOKS[look]) : t('plans.anyDay');
}
