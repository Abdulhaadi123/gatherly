import { describe, expect, it } from 'vitest';
import type { Plan } from '@/features/plans/queries';
import type { Post } from '@/features/posts/queries';
import { clipToPlay, type FeedItem, mixFeed } from './feed';

const at = (hour: number) => `2026-12-01T${String(hour).padStart(2, '0')}:00:00.000Z`;
const post = (id: string, hour: number, extra: Partial<Post> = {}) =>
  ({ id, createdAt: at(hour), event: null, videoUrl: null, ...extra }) as Post;
const plan = (id: string, hour: number) => ({ id, createdAt: at(hour) }) as Plan;
const ids = (items: FeedItem[]) => items.map((item) => item.id);

describe('mixFeed', () => {
  const posts = [post('p9', 9), post('p7', 7), post('p5', 5), post('p3', 3)];

  it('puts plans where their time puts them', () => {
    const plans = [plan('a8', 8), plan('b4', 4), plan('c1', 1)];
    const input = { posts, plans, sort: 'latest' as const };
    // The oldest waits: older posts may still come, and they belong above it.
    expect(ids(mixFeed({ ...input, complete: false }))).toEqual([
      'p9',
      'a8',
      'p7',
      'p5',
      'b4',
      'p3',
    ]);
    expect(ids(mixFeed({ ...input, complete: true })).at(-1)).toBe('c1');
  });

  it('spreads plans between liked posts, and shows them all at the end', () => {
    const plans = [plan('a', 1), plan('b', 2)];
    const input = { posts, plans, sort: 'recommended' as const };
    expect(ids(mixFeed({ ...input, complete: false }))).toEqual(['p9', 'p7', 'p5', 'a', 'p3']);
    expect(ids(mixFeed({ ...input, complete: true })).at(-1)).toBe('b');
  });

  it('shows plans even when nobody has posted', () => {
    const only = { posts: [], plans: [plan('a', 1)], sort: 'latest' as const };
    expect(ids(mixFeed({ ...only, complete: true }))).toEqual(['a']);
  });
});

describe('clipToPlay', () => {
  it('is the first clip of an event in view', () => {
    const event = { id: 'e', title: 'Walk' };
    const items = mixFeed({
      posts: [
        post('text', 9),
        post('ordinary video', 8, { videoUrl: 'v' }),
        post('photo', 7, { event }),
        post('clip', 6, { event, videoUrl: 'v' }),
      ],
      plans: [],
      sort: 'latest',
      complete: true,
    });
    expect(clipToPlay(items)).toBe('clip');
    expect(clipToPlay(items.slice(0, 3))).toBeNull();
  });
});
