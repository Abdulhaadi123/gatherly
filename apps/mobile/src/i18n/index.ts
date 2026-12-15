import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { I18nManager } from 'react-native';
import { initReactI18next } from 'react-i18next';
import { type AppLanguage, DEFAULT_LANGUAGE, isRtlLanguage, resolveLanguage } from './language';
import ar from './locales/ar.json';
import en from './locales/en.json';

export * from './language';

/**
 * Starts i18next and aligns the layout direction with the language.
 * Direction changes only take effect on the next app launch (a React Native
 * rule), so the settings screen (Phase 1) asks the user to restart after a switch.
 */
export function initI18n(saved?: string | null): AppLanguage {
  const language = resolveLanguage(
    getLocales().map((l) => l.languageTag),
    saved,
  );

  if (!i18n.isInitialized) {
    // `use` is the documented i18next plugin API; the lint rule only guesses.
    // eslint-disable-next-line import/no-named-as-default-member
    void i18n.use(initReactI18next).init({
      resources: { en: { translation: en }, ar: { translation: ar } },
      lng: language,
      fallbackLng: DEFAULT_LANGUAGE,
      interpolation: { escapeValue: false },
      returnNull: false,
    });
  }

  const rtl = isRtlLanguage(language);
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) I18nManager.forceRTL(rtl);

  return language;
}

export { i18n };
