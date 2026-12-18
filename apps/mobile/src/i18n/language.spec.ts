import { describe, expect, it } from 'vitest';
import en from './locales/en.json';
import ar from './locales/ar.json';
import { isRtlLanguage, isSupportedLanguage, resolveLanguage } from './language';

describe('resolveLanguage', () => {
  it('prefers a valid saved choice over the phone language', () => {
    expect(resolveLanguage(['en-US'], 'ar')).toBe('ar');
  });

  it('uses the first supported phone language', () => {
    expect(resolveLanguage(['fr-FR', 'ar-EG', 'en-US'])).toBe('ar');
  });

  it('falls back to English', () => {
    expect(resolveLanguage(['fr-FR', 'de-DE'])).toBe('en');
    expect(resolveLanguage([], 'xx')).toBe('en');
  });
});

describe('language checks', () => {
  it('flags Arabic (any region) as right-to-left', () => {
    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('ar-EG')).toBe(true);
    expect(isRtlLanguage('en-US')).toBe(false);
  });

  it('recognises supported languages with a region', () => {
    expect(isSupportedLanguage('ar-EG')).toBe(true);
    expect(isSupportedLanguage('fr')).toBe(false);
  });
});

/** Walks a nested object and returns "a.b.c" for every string leaf. */
function keysOf(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null
      ? keysOf(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

/** Plural forms differ by language (English has one/other, Arabic six), so they are compared by their base key. */
const PLURAL = /_(zero|one|two|few|many|other)$/;
const baseKeys = (obj: Record<string, unknown>) => [
  ...new Set(keysOf(obj).map((k) => k.replace(PLURAL, ''))),
];

describe('translations', () => {
  it('Arabic has exactly the same keys as English (no missing or stray strings)', () => {
    expect(baseKeys(ar).sort()).toEqual(baseKeys(en).sort());
  });

  it('every plural text also has a plain fallback, so no language ever shows a raw key', () => {
    for (const locale of [en, ar]) {
      const all = new Set(keysOf(locale));
      const lonely = [...all].filter((k) => PLURAL.test(k) && !all.has(k.replace(PLURAL, '')));
      expect(lonely).toEqual([]);
    }
  });

  it('has no empty strings', () => {
    const empty = (o: Record<string, unknown>): boolean =>
      Object.values(o).some((v) =>
        typeof v === 'object' && v !== null ? empty(v as Record<string, unknown>) : v === '',
      );
    expect(empty(en)).toBe(false);
    expect(empty(ar)).toBe(false);
  });
});
