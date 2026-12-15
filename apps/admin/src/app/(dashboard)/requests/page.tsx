import type { Metadata } from 'next';
import Link from 'next/link';
import { ReasonForm } from '@/components/forms';
import { Badge, Card, Empty, NextPage, PageTitle, dateTime } from '@/components/ui';
import { decideRequestAction } from '@/lib/actions';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Change requests' };

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

export default async function RequestsPage({ searchParams }: PageProps<'/requests'>) {
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) ?? 'PENDING';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/change-requests', { params: { query: { status, cursor, limit: 25 } } }),
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Change requests" />
      <p className="mb-4 text-sm text-muted">
        Names and gender are fixed once set. Approving applies the change at once and tells the
        person.
      </p>
      <div className="mb-5 flex gap-2">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/requests?status=${s}`}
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
          {page.items.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  <Link href={`/users/${r.user.id}`} className="hover:underline">
                    {r.user.displayName}
                  </Link>{' '}
                  <span className="font-normal text-muted">
                    wants to change their {r.field.toLowerCase()}
                  </span>
                </p>
                <Badge value={r.status} />
              </div>
              <p className="mt-2 text-sm">
                <span className="text-muted">{r.currentValue ?? '–'}</span> →{' '}
                <strong>{r.newValue}</strong>
              </p>
              <p className="text-xs text-muted">{dateTime(r.createdAt)}</p>
              {r.reason ? <p className="mt-2 text-sm">Decision note: {r.reason}</p> : null}
              {r.status === 'PENDING' ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <ReasonForm
                    action={decideRequestAction.bind(null, r.id, 'approve')}
                    label="Approve"
                    needsReason={false}
                    placeholder="Note (optional)"
                  />
                  <ReasonForm
                    action={decideRequestAction.bind(null, r.id, 'reject')}
                    label="Reject"
                    placeholder="Why? (they will see this)"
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
        href={`/requests?status=${status}&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
