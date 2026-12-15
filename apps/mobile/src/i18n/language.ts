/** Pure language helpers: no React Native imports, so they are unit-tested. */
export const SUPPORTED_LANGUAGES = ['en', 'ar'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: AppLanguage = 'en';

/** Languages written right to left. The whole layout mirrors for these. */
const RTL_LANGUAGES: readonly string[] = ['ar'];

/** "ar-EG" -> "ar". */
export function baseLanguage(tag: string): string {
  return tag.toLowerCase().split(/[-_]/)[0] ?? '';
}

export function isSupportedLanguage(tag: string): tag is AppLanguage {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(baseLanguage(tag));
}

export function isRtlLanguage(tag: string): boolean {
  return RTL_LANGUAGES.includes(baseLanguage(tag));
}

/**
 * Picks the app language: the user's saved choice if valid, otherwise the first
 * phone language we support, otherwise English.
 */
export function resolveLanguage(deviceTags: readonly string[], saved?: string | null): AppLanguage {
  if (saved && isSupportedLanguage(saved)) return baseLanguage(saved) as AppLanguage;
  for (const tag of deviceTags) {
    if (isSupportedLanguage(tag)) return baseLanguage(tag) as AppLanguage;
  }
  return DEFAULT_LANGUAGE;
}
