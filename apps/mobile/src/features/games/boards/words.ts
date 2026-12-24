import { useTranslation } from 'react-i18next';

/** Questions and words come in both languages; this picks the one the app is set to. */
export function usePick(): (text: { en: string; ar: string }) => string {
  const { i18n } = useTranslation();
  return (text) => (i18n.language.startsWith('ar') ? text.ar : text.en);
}
