import { I18nManager } from 'react-native';
import { getLocales } from 'expo-localization';
import { type AppLanguage, i18n, isRtlLanguage, resolveLanguage } from '@/i18n';
import { prefs } from '@/lib/prefs';

/** What to read in; null follows the phone. */
export type LanguageChoice = AppLanguage | null;

/**
 * Switches the app language. Text changes at once; mirroring the layout for right-to-left needs an app
 * restart (a React Native rule), so the caller tells the person when `restartNeeded` is true.
 */
export async function switchLanguage(
  choice: LanguageChoice,
): Promise<{ language: AppLanguage; restartNeeded: boolean }> {
  const language = resolveLanguage(
    getLocales().map((locale) => locale.languageTag),
    choice,
  );
  await i18n.changeLanguage(language);
  await prefs.set({ language: choice });
  const rtl = isRtlLanguage(language);
  const restartNeeded = I18nManager.isRTL !== rtl;
  if (restartNeeded) {
    I18nManager.allowRTL(true);
    I18nManager.forceRTL(rtl);
  }
  return { language, restartNeeded };
}
