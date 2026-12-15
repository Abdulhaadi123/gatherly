import { I18nManager } from 'react-native';
import { i18n, isRtlLanguage } from '@/i18n';
import { prefs } from '@/lib/prefs';

/**
 * Switches the app language. Text changes at once; mirroring the layout for right-to-left needs an app
 * restart (a React Native rule), so the caller tells the person when `restartNeeded` is true.
 */
export async function switchLanguage(language: 'en' | 'ar'): Promise<{ restartNeeded: boolean }> {
  await i18n.changeLanguage(language);
  await prefs.set({ language });
  const rtl = isRtlLanguage(language);
  const restartNeeded = I18nManager.isRTL !== rtl;
  if (restartNeeded) {
    I18nManager.allowRTL(true);
    I18nManager.forceRTL(rtl);
  }
  return { restartNeeded };
}
