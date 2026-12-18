import type { Metadata } from 'next';
import Link from 'next/link';
import { ApproveCircleForm, ReasonForm } from '@/components/forms';
import { Badge, Card, Empty, NextPage, PageTitle, dateTime } from '@/components/ui';
import { archiveCircleAction, decideCircleAction } from '@/lib/actions';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Circles' };

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED'] as const;

export default async function CirclesPage({ searchParams }: PageProps<'/circles'>) {
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) ?? 'PENDING';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/circles', { params: { query: { status, cursor, limit: 25 } } }),
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Circles" />
      <p className="mb-4 text-sm text-muted">
        New circles stay hidden until you approve them. Check the name, the description and the
        cover picture, then publish or send them back with a reason the creator will see.
      </p>
      <div className="mb-5 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/circles?status=${s}`}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${status === s ? 'bg-primary text-white' : 'border border-border'}`}
          >
            {s.toLowerCase()}
          </Link>
        ))}
      </div>

      {page.items.length === 0 ? (
        <Empty>Nothing here.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {page.items.map((c) => (
            <Card key={c.id}>
              <div className="flex gap-4">
                {/* Signed, short-lived storage links: plain <img>, no image optimiser needed. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={c.coverUrl}
                  alt={`Cover of ${c.name}`}
                  className="h-28 w-40 shrink-0 rounded-2xl bg-border object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-lg font-bold">{c.name}</p>
                    <Badge value={c.status} />
                  </div>
                  <p className="text-sm text-muted">
                    {c.category.replaceAll('_', ' ').toLowerCase()} · {c.city}
                    {c.skill ? ` · skill: ${c.skill}` : ''} · {c.memberCount} member
                    {c.memberCount === 1 ? '' : 's'}
                    {c.requiresApproval ? ' · request to join' : ''}
                  </p>
                  <p className="mt-2 text-sm">{c.description}</p>
                  <p className="mt-2 text-xs text-muted">
                    By{' '}
                    <Link href={`/users/${c.createdBy.id}`} className="hover:underline">
                      {c.createdBy.displayName}
                    </Link>{' '}
                    ({c.createdBy.email}){c.showCreator ? ', name shown on the circle' : ''} ·{' '}
                    {dateTime(c.createdAt)}
                  </p>
                  {c.reviewNote ? (
                    <p className="mt-2 text-sm">Decision note: {c.reviewNote}</p>
                  ) : null}
                </div>
              </div>

              {c.status === 'PENDING' ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <ApproveCircleForm action={decideCircleAction.bind(null, c.id, 'approve')} />
                  <ReasonForm
                    action={decideCircleAction.bind(null, c.id, 'reject')}
                    label="Reject"
                    placeholder="Why? (the creator will see this)"
                    danger
                  />
                </div>
              ) : null}
              {c.status === 'APPROVED' ? (
                <div className="mt-4 max-w-sm">
                  <ReasonForm
                    action={archiveCircleAction.bind(null, c.id)}
                    label="Take down"
                    needsReason={false}
                    placeholder="Why? (kept in the audit log)"
                    danger
                  />
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
      <NextPage
        show={page.nextCursor !== null}
        href={`/circles?status=${status}&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
