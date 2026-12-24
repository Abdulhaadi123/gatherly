/** The rules of the post screens that need no React: what may be sent, how times read, how caches change. */

export const MAX_POST_LENGTH = 5000;
export const MAX_POLL_OPTIONS = 6;
export const MAX_POLL_OPTION_LENGTH = 80;

export interface PollDraft {
  options: string[];
  allowMultiple: boolean;
}

export const cleanOptions = (options: readonly string[]) =>
  options.map((o) => o.trim()).filter(Boolean);

/** Why a post cannot be sent yet, as an i18n key, or null. The server checks the same rules again. */
export function postProblem(draft: {
  body: string;
  /** A picture or a video. */
  hasMedia: boolean;
  poll: PollDraft | null;
}): string | null {
  if (draft.body.trim().length > MAX_POST_LENGTH) return 'posts.compose.tooLong';
  if (draft.poll) {
    const options = cleanOptions(draft.poll.options);
    if (options.length < 2) return 'posts.compose.pollNeedsTwo';
    if (new Set(options.map((o) => o.toLocaleLowerCase())).size !== options.length)
      return 'posts.compose.pollDuplicates';
    return null;
  }
  return draft.body.trim() || draft.hasMedia ? null : 'posts.compose.empty';
}

/** What the person's vote becomes after they tap one option. */
export function nextVote(
  poll: { allowMultiple: boolean; options: readonly { id: string; votedByMe: boolean }[] },
  tapped: string,
): string[] {
  const mine = poll.options.filter((o) => o.votedByMe).map((o) => o.id);
  if (mine.includes(tapped)) return mine.filter((id) => id !== tapped);
  return poll.allowMultiple ? [...mine, tapped] : [tapped];
}

export const share = (count: number, total: number) =>
  total > 0 ? Math.round((count / total) * 100) : 0;

export type Age =
  { unit: 'now' } | { unit: 'minutes' | 'hours' | 'days'; count: number } | { unit: 'date' };

/** How old something is, in the coarsest unit that still says something: 5m, 3h, 2d, then a date. */
export function ageOf(iso: string, now: number): Age {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return { unit: 'now' };
  if (minutes < 60) return { unit: 'minutes', count: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { unit: 'hours', count: hours };
  const days = Math.floor(hours / 24);
  if (days < 7) return { unit: 'days', count: days };
  return { unit: 'date' };
}

interface Pages<T> {
  pages: { items: T[] }[];
}

/**
 * Applies `change` to one item wherever it sits in a cached infinite list. Returns the same object
 * when the item is not there, so lists that did not change do not re-render.
 */
export function patchInPages<D extends Pages<{ id: string }>>(
  data: D | undefined,
  id: string,
  change: (item: D['pages'][number]['items'][number]) => D['pages'][number]['items'][number],
): D | undefined {
  if (!data?.pages.some((page) => page.items.some((item) => item.id === id))) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => (item.id === id ? change(item) : item)),
    })),
  };
}
