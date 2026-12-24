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
import { faceCheckAction } from '@/lib/actions/people';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Face checks' };

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

/** Signed, short-lived storage links: plain <img>, no image optimiser needed. */
function Picture({ url, label }: { url: string | null; label: string }) {
  return (
    <figure className="flex-1">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={label} className="aspect-square w-full rounded-2xl object-cover" />
      ) : (
        <div className="flex aspect-square w-full items-center justify-center rounded-2xl bg-surface-muted text-sm text-muted">
          Not available
        </div>
      )}
      <figcaption className="mt-1 text-center text-xs text-muted">{label}</figcaption>
    </figure>
  );
}

export default async function VerificationPage({ searchParams }: PageProps<'/verification'>) {
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) ?? 'PENDING';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/face-checks', { params: { query: { status, cursor, limit: 20 } } }),
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Face checks" />
      <p className="mb-4 text-sm text-muted">
        Is the selfie the same person as the profile photo? The selfie is deleted once you decide.
      </p>
      <Tabs items={statusTabs('/verification', STATUSES, status)} />

      {page.items.length === 0 ? (
        <Empty>Nothing to check.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {page.items.map((check) => (
            <Card key={check.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/users/${check.user.id}`} className="font-semibold hover:underline">
                  {check.user.displayName}
                </Link>
                <Badge value={check.status} />
              </div>
              <p className="text-xs text-muted">
                {check.user.email} · sent {dateTime(check.createdAt)}
              </p>
              {check.photoChanged ? (
                <p className="mt-3 rounded-xl bg-surface-muted p-3 text-sm">
                  Their main photo changed after this selfie. Turn it down so they can try again.
                </p>
              ) : null}
              {check.status === 'PENDING' ? (
                <div className="mt-3 flex gap-3">
                  <Picture url={check.photoUrl} label="Profile photo" />
                  <Picture url={check.selfieUrl} label="Selfie" />
                </div>
              ) : null}
              {check.reason ? <p className="mt-2 text-sm">Reason: {check.reason}</p> : null}
              {check.status === 'PENDING' ? (
                <div className="mt-4 flex flex-col gap-3">
                  {check.photoChanged ? null : (
                    <ReasonForm
                      action={faceCheckAction.bind(null, check.id, 'approve')}
                      label="Same person: verify"
                      needsReason={false}
                    />
                  )}
                  <ReasonForm
                    action={faceCheckAction.bind(null, check.id, 'reject')}
                    label="Turn down"
                    placeholder="Why (they will read this)"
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
        href={`/verification?status=${status}&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
