import { describe, expect, it } from 'vitest';
import { STARTER_WORDS } from './starter-words.js';
import { wordFilter } from './word-filter.js';

const blocks = wordFilter(['idiot', 'stup*', 'go away', 'nigger', 'أحمق', '  ', '***']);

describe('blocked words', () => {
  it.each([
    'You IDIOT!',
    'an id1ot, really',
    'idiooooot',
    'ídíot',
    'i\u200bdiot',
    'so stupid',
    '$tupid',
    'Go  away.',
    'go\naway',
    'niggger',
    'أَحْمَق',
  ])('finds one in %j', (text) => {
    expect(blocks(text)).toBe(true);
  });

  it.each([
    'idiotic is another word',
    'I flew to Niger',
    'go far away',
    'call 0300 1234567',
    '100$',
    'مرحبا بكم',
    '',
  ])('leaves %j alone', (text) => {
    expect(blocks(text)).toBe(false);
  });

  it('blocks nothing with an empty list', () => {
    expect(wordFilter([])('idiot')).toBe(false);
  });

  it('starts with a list that spares ordinary sentences', () => {
    const starter = wordFilter(STARTER_WORDS);
    for (const text of [
      'Scunthorpe United at the Dickens festival',
      'Chai, cricket and a class about assassins in history',
      'Bohat maza aya, phir milte hain!',
      'Kick-off at 7, bring your own shuttlecock',
      'لقاء القهوة يوم الجمعة',
    ])
      expect(starter(text), text).toBe(false);
  });

  it('reads a long text in a moment', () => {
    const started = performance.now();
    wordFilter(STARTER_WORDS)('aaaa bbbb cccc '.repeat(700));
    expect(performance.now() - started).toBeLessThan(200);
  });
});
