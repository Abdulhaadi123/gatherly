import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, ReasonForm } from '@/components/forms';
import {
  Badge,
  Card,
  Empty,
  NextPage,
  PageTitle,
  Tabs,
  dateTime,
  rupees,
  statusTabs,
} from '@/components/ui';
import { decideListingAction } from '@/lib/actions/content';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Thrift' };

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'SOLD', 'REMOVED'] as const;

export default async function ThriftPage({ searchParams }: PageProps<'/thrift'>) {
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) ?? 'PENDING';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/listings', { params: { query: { status, cursor, limit: 25 } } }),
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Thrift" />
      <p className="mb-4 text-sm text-muted">
        Things members want to sell. Nothing is shown in the city until you approve it. Look for
        anything banned, a picture of something else, or contact details in the picture.
      </p>
      <Tabs items={statusTabs('/thrift', STATUSES, status)} />

      {page.items.length === 0 ? (
        <Empty>Nothing here.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {page.items.map((listing) => (
            <Card key={listing.id}>
              <div className="flex gap-4">
                <a href={listing.photoUrl} target="_blank" rel="noreferrer" className="shrink-0">
                  {/* Signed, short-lived storage links: plain <img>, no image optimiser needed. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={listing.photoUrl}
                    alt={listing.title}
                    className="h-40 w-32 rounded-2xl bg-border object-cover"
                  />
                </a>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-lg font-bold">{listing.title}</p>
                    <Badge value={listing.status} />
                  </div>
                  <p className="font-semibold">{rupees(listing.priceMinor)}</p>
                  <p className="mt-1 text-sm text-muted">
                    <Link href={`/users/${listing.seller.id}`} className="hover:underline">
                      {listing.seller.displayName}
                    </Link>{' '}
                    · {listing.city} · {dateTime(listing.createdAt)}
                  </p>
                  {listing.reviewNote ? (
                    <p className="mt-2 text-sm">Told the seller: {listing.reviewNote}</p>
                  ) : null}
                </div>
              </div>

              {listing.status === 'PENDING' ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <ActionForm
                    action={decideListingAction.bind(null, listing.id, 'approve')}
                    label="Approve"
                  />
                  <ReasonForm
                    action={decideListingAction.bind(null, listing.id, 'reject')}
                    label="Reject"
                    placeholder="Why? (the seller will see this)"
                    danger
                  />
                </div>
              ) : null}
              {listing.status === 'APPROVED' ? (
                <div className="mt-4 max-w-sm">
                  <ReasonForm
                    action={decideListingAction.bind(null, listing.id, 'remove')}
                    label="Take down"
                    placeholder="Why? (the seller will see this)"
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
        href={`/thrift?status=${status}&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
