import { i18n } from '@/i18n';

/** A city's name in the app's language. */
export function cityName(city: { name: string; nameAr: string | null }): string {
  return i18n.language.startsWith('ar') && city.nameAr ? city.nameAr : city.name;
}
