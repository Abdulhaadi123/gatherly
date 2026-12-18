import { describe, expect, it } from 'vitest';
import { ageOf, nextVote, patchInPages, postProblem, share } from './logic';

describe('postProblem', () => {
  const draft = { body: '', hasImage: false, poll: null };

  it('wants words, a picture or a poll', () => {
    expect(postProblem(draft)).toBe('posts.compose.empty');
    expect(postProblem({ ...draft, body: '   ' })).toBe('posts.compose.empty');
    expect(postProblem({ ...draft, body: 'hello' })).toBeNull();
    expect(postProblem({ ...draft, hasImage: true })).toBeNull();
  });

  it('keeps to 5000 characters', () => {
    expect(postProblem({ ...draft, body: 'x'.repeat(5000) })).toBeNull();
    expect(postProblem({ ...draft, body: 'x'.repeat(5001) })).toBe('posts.compose.tooLong');
  });

  it('wants two different poll options, ignoring empty boxes', () => {
    const poll = (options: string[]) => ({ ...draft, poll: { options, allowMultiple: false } });
    expect(postProblem(poll(['Chai', '', '  ']))).toBe('posts.compose.pollNeedsTwo');
    expect(postProblem(poll(['Chai', 'chai ']))).toBe('posts.compose.pollDuplicates');
    expect(postProblem(poll(['Chai', 'Coffee', '']))).toBeNull();
  });
});

describe('nextVote', () => {
  const options = [
    { id: 'a', votedByMe: true },
    { id: 'b', votedByMe: false },
  ];

  it('moves the vote on a single-choice poll', () => {
    expect(nextVote({ allowMultiple: false, options }, 'b')).toEqual(['b']);
  });

  it('adds to the vote on a multiple-choice poll', () => {
    expect(nextVote({ allowMultiple: true, options }, 'b')).toEqual(['a', 'b']);
  });

  it('takes a vote back when the chosen option is tapped again', () => {
    expect(nextVote({ allowMultiple: false, options }, 'a')).toEqual([]);
    expect(nextVote({ allowMultiple: true, options }, 'a')).toEqual([]);
  });
});

describe('share', () => {
  it('is a whole percentage, and zero before anyone voted', () => {
    expect(share(0, 0)).toBe(0);
    expect(share(1, 3)).toBe(33);
    expect(share(3, 3)).toBe(100);
  });
});

describe('ageOf', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it.each([
    [20_000, { unit: 'now' }],
    [5 * 60_000, { unit: 'minutes', count: 5 }],
    [59 * 60_000, { unit: 'minutes', count: 59 }],
    [3 * 3_600_000, { unit: 'hours', count: 3 }],
    [2 * 86_400_000, { unit: 'days', count: 2 }],
    [8 * 86_400_000, { unit: 'date' }],
  ])('%i ms ago', (ms, expected) => {
    expect(ageOf(ago(ms), now)).toEqual(expected);
  });

  it('treats a clock that is slightly behind as "now"', () => {
    expect(ageOf(ago(-5000), now)).toEqual({ unit: 'now' });
  });
});

describe('patchInPages', () => {
  const data = {
    pageParams: [undefined],
    pages: [
      {
        items: [
          { id: '1', likes: 0 },
          { id: '2', likes: 3 },
        ],
      },
      { items: [{ id: '3', likes: 1 }] },
    ],
  };

  it('changes only the matching item', () => {
    const next = patchInPages(data, '2', (p) => ({ ...p, likes: p.likes + 1 }));
    expect(next?.pages[0]?.items).toEqual([
      { id: '1', likes: 0 },
      { id: '2', likes: 4 },
    ]);
    expect(next?.pages[1]?.items).toEqual([{ id: '3', likes: 1 }]);
    expect(data.pages[0]?.items[1]?.likes).toBe(3);
  });

  it('returns the same object when the item is not in the list', () => {
    expect(patchInPages(data, 'missing', (p) => p)).toBe(data);
    expect(patchInPages(undefined as typeof data | undefined, '1', (p) => p)).toBeUndefined();
  });
});
