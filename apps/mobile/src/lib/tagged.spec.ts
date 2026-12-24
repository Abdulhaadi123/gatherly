import { describe, expect, it } from 'vitest';
import ar from '@/i18n/locales/ar.json';
import en from '@/i18n/locales/en.json';
import { pieces, plain } from './tagged';

describe('sentences with links', () => {
  it('are cut where the tags are', () => {
    expect(pieces('See the <a>first</a> and <b>second</b>.')).toEqual([
      { text: 'See the ' },
      { text: 'first', tag: 'a' },
      { text: ' and ' },
      { text: 'second', tag: 'b' },
      { text: '.' },
    ]);
    expect(pieces('Nothing here')).toEqual([{ text: 'Nothing here' }]);
    expect(plain('<a>All</a> of it')).toBe('All of it');
  });

  it('link to the same pages in every language', () => {
    const pages = (sentence: string) => pieces(sentence).flatMap((piece) => piece.tag ?? []);
    for (const locale of [en, ar]) {
      expect(pages(locale.auth.agreeTo)).toEqual(['terms', 'guidelines', 'privacy']);
      expect(pages(locale.onboarding.terms)).toEqual(['terms']);
    }
  });
});
