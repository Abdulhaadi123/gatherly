import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ApiStatus } from '@/components/api-status';
import { Badge, Card, PageTitle, dateTime } from '@/components/ui';
import { attempt } from '@/lib/api';

export const metadata: Metadata = { title: 'Overview' };

/** The work waiting for a human: profiles to approve and reports to read. */
async function Queues() {
  const [people, requests, reports] = await Promise.all([
    attempt((api) =>
      api.GET('/v1/admin/users', { params: { query: { status: 'PENDING_APPROVAL', limit: 5 } } }),
    ),
    attempt((api) =>
      api.GET('/v1/admin/change-requests', {
        params: { query: { status: 'PENDING', limit: 100 } },
      }),
    ),
    attempt((api) =>
      api.GET('/v1/admin/reports', { params: { query: { status: 'OPEN', limit: 100 } } }),
    ),
  ]);

  const count = (
    r:
      | { ok: true; data: { items: unknown[]; nextCursor: string | null } }
      | { ok: false; message: string },
  ) => (r.ok ? `${r.data.items.length}${r.data.nextCursor ? '+' : ''}` : '–');

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Profiles waiting"
          value={
            people.ok ? `${people.data.items.length}${people.data.nextCursor ? '+' : ''}` : '–'
          }
          href="/users?status=PENDING_APPROVAL"
        />
        <Stat label="Change requests" value={count(requests)} href="/requests" />
        <Stat label="Open reports" value={count(reports)} href="/reports" />
      </div>

      <Card className="mt-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
          Newest profiles to review
        </h2>
        {people.ok && people.data.items.length > 0 ? (
          <ul className="divide-y divide-border">
            {people.data.items.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-3">
                <Link href={`/users/${u.id}`} className="font-semibold hover:underline">
                  {u.displayName}
                  {u.onboardingCompleted ? null : (
                    <span className="ms-2 text-xs font-normal text-muted">(still signing up)</span>
                  )}
                </Link>
                <span className="flex items-center gap-3 text-sm text-muted">
                  {u.photoCount} photo(s) · {u.profileCompletion}% <Badge value={u.status} />{' '}
                  {dateTime(u.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            {people.ok ? 'Nobody is waiting. 🎉' : 'Your role cannot see people.'}
          </p>
        )}
      </Card>
    </>
  );
}

function Stat({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link
      href={href}
      className="rounded-3xl border border-border bg-surface p-5 hover:bg-surface-muted"
    >
      <p className="text-4xl font-extrabold">{value}</p>
      <p className="text-sm text-muted">{label}</p>
    </Link>
  );
}

export default function OverviewPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageTitle title="Overview" />
      <Suspense fallback={<p className="text-muted">Loading queues…</p>}>
        <Queues />
      </Suspense>
      <Card>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted">
          API connection
        </h2>
        <Suspense fallback={<p className="text-sm text-muted">Checking…</p>}>
          <ApiStatus />
        </Suspense>
      </Card>
    </div>
  );
}
