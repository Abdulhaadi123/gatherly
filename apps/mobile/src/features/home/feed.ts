import type { Plan } from '@/features/plans/queries';
import type { Post } from '@/features/posts/queries';

export type FeedItem =
  { type: 'post'; id: string; post: Post } | { type: 'plan'; id: string; plan: Plan };

/** Between how many posts the most liked feed shows a plan. */
const POSTS_PER_PLAN = 3;

interface Loaded {
  posts: Post[];
  plans: Plan[];
  sort: 'recommended' | 'latest';
  /** There are no more posts to load, so whatever plans are left can go to the end. */
  complete: boolean;
}

/**
 * The home feed: posts with the city's open plans among them. By time, a plan stands where its date
 * puts it, and waits until the posts around it are loaded, so nothing is ever inserted above the reader.
 */
export function mixFeed({ posts, plans, sort, complete }: Loaded): FeedItem[] {
  const items: FeedItem[] = [];
  let next = 0;
  const addPlan = () => {
    const plan = plans[next++]!;
    items.push({ type: 'plan', id: plan.id, plan });
  };

  posts.forEach((post, index) => {
    if (sort === 'latest')
      while (next < plans.length && plans[next]!.createdAt > post.createdAt) addPlan();
    items.push({ type: 'post', id: post.id, post });
    if (sort === 'recommended' && (index + 1) % POSTS_PER_PLAN === 0 && next < plans.length)
      addPlan();
  });
  if (complete) while (next < plans.length) addPlan();
  return items;
}

/** The clip among the items in view that should play: the first one. */
export const clipToPlay = (inView: FeedItem[]): string | null =>
  inView.find((item) => item.type === 'post' && item.post.event && item.post.videoUrl)?.id ?? null;
