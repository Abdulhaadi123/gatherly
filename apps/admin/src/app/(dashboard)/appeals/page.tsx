import type { Metadata } from 'next';
import Link from 'next/link';
import { ReasonForm } from '@/components/forms';
import {
  Badge,
  Card,
  Empty,
  NextPage,
  PageTitle,
  Tabs,
  dateTime,
  statusTabs,
} from '@/components/ui';
import { appealAction } from '@/lib/actions/people';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Appeals' };

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

export default async function AppealsPage({ searchParams }: PageProps<'/appeals'>) {
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) ?? 'PENDING';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/appeals', { params: { query: { status, cursor, limit: 25 } } }),
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Appeals" />
      <p className="mb-4 text-sm text-muted">
        Accepting lifts the suspension or ban. Either answer is emailed to them.
      </p>
      <Tabs items={statusTabs('/appeals', STATUSES, status)} />

      {page.items.length === 0 ? (
        <Empty>No appeals here.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {page.items.map((appeal) => (
            <Card key={appeal.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/users/${appeal.user.id}`} className="font-semibold hover:underline">
                  {appeal.user.displayName}
                </Link>
                <Badge value={appeal.status} />
              </div>
              <p className="text-xs text-muted">
                {appeal.user.email} · {appeal.user.status.toLowerCase()} · sent{' '}
                {dateTime(appeal.createdAt)}
              </p>
              {appeal.user.statusReason ? (
                <p className="mt-3 text-sm text-muted">Decision: {appeal.user.statusReason}</p>
              ) : null}
              <p className="mt-2 whitespace-pre-wrap text-sm">&ldquo;{appeal.message}&rdquo;</p>
              {appeal.reply ? <p className="mt-2 text-sm">Reply: {appeal.reply}</p> : null}
              {appeal.status === 'PENDING' ? (
                <div className="mt-4 flex flex-col gap-3">
                  <ReasonForm
                    action={appealAction.bind(null, appeal.id, 'accept')}
                    label="Accept and reopen the account"
                    needsReason={false}
                    placeholder="Note for their email (optional)"
                  />
                  <ReasonForm
                    action={appealAction.bind(null, appeal.id, 'reject')}
                    label="Keep the decision"
                    placeholder="Why (goes in their email)"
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
        href={`/appeals?status=${status}&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
