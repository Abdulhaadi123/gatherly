import type { Metadata } from 'next';
import Link from 'next/link';
import { ConfirmForm } from '@/components/forms';
import { Card, Empty, NextPage, PageTitle, SearchForm, dateTime } from '@/components/ui';
import { pinPostAction } from '@/lib/actions/content';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Posts' };

export default async function PostsPage({ searchParams }: PageProps<'/posts'>) {
  const params = await searchParams;
  const q =
    typeof params.q === 'string' && params.q.trim().length >= 2 ? params.q.trim() : undefined;
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/posts', { params: { query: { q, cursor, limit: 25 } } }),
  );
  const others = page.items.filter((post) => post.id !== page.pinned?.id);

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Posts" />
      <p className="mb-5 text-sm text-muted">
        Posts shared with every city. The pinned one stays on top of “Global posts” for everybody;
        pinning another takes its place. Posts are taken down from Reports.
      </p>
      <div className="mb-5 flex">
        <SearchForm action="/posts" placeholder="Words in the post" q={q} />
      </div>

      <div className="flex flex-col gap-4">
        {page.pinned ? <PostCard post={page.pinned} pinned /> : null}
        {others.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
        {!page.pinned && others.length === 0 ? <Empty>Nothing here.</Empty> : null}
      </div>
      <NextPage
        show={page.nextCursor !== null}
        href={`/posts?${q ? `q=${encodeURIComponent(q)}&` : ''}cursor=${page.nextCursor}`}
      />
    </div>
  );
}

interface AdminPost {
  id: string;
  body: string;
  author: { id: string; displayName: string };
  isAnonymous: boolean;
  city: string | null;
  createdAt: string;
  likeCount: number;
  commentCount: number;
}

function PostCard({ post, pinned = false }: { post: AdminPost; pinned?: boolean }) {
  return (
    <Card>
      {pinned ? <p className="mb-2 text-xs font-bold uppercase text-primary">Pinned now</p> : null}
      <p className="whitespace-pre-line">{post.body || 'A picture or clip without words'}</p>
      <p className="mt-2 text-sm text-muted">
        <Link href={`/users/${post.author.id}`} className="hover:underline">
          {post.author.displayName}
        </Link>
        {post.isAnonymous ? ' (posted anonymously)' : ''} · {post.city ?? 'No city'} ·{' '}
        {dateTime(post.createdAt)} · {post.likeCount} likes · {post.commentCount} comments
      </p>
      <div className="mt-4">
        <ConfirmForm
          action={pinPostAction.bind(null, post.id, !pinned)}
          label={pinned ? 'Unpin' : 'Pin to the top'}
          confirm={pinned ? 'Take this post off the top?' : 'Keep this post on top for everybody?'}
        />
      </div>
    </Card>
  );
}
