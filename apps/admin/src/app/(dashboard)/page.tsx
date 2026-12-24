import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ApiStatus } from '@/components/api-status';
import { Badge, Card, Heading, PageTitle, dateTime } from '@/components/ui';
import { attempt, call } from '@/lib/api';
import { canSee } from '@/lib/nav';
import { Metrics } from './metrics';

export const metadata: Metadata = { title: 'Overview' };

const QUEUES = [
  { key: 'profiles', label: 'Profiles waiting', href: '/users?status=PENDING_APPROVAL' },
  { key: 'circles', label: 'New circles', href: '/circles' },
  { key: 'listings', label: 'Things to sell', href: '/thrift' },
  { key: 'faceChecks', label: 'Face checks', href: '/verification' },
  { key: 'reports', label: 'Open reports', href: '/reports' },
  { key: 'appeals', label: 'Appeals', href: '/appeals' },
  { key: 'changeRequests', label: 'Change requests', href: '/requests' },
  { key: 'payments', label: 'Payments to check', href: '/payments' },
  { key: 'refunds', label: 'Refunds to settle', href: '/payments?tab=refunds' },
] as const;

/** The work waiting for a human: every queue this role works on, and the newest profiles. */
async function Queues() {
  const [waiting, people] = await Promise.all([
    call((api) => api.GET('/v1/admin/waiting')),
    attempt((api) =>
      api.GET('/v1/admin/users', { params: { query: { status: 'PENDING_APPROVAL', limit: 5 } } }),
    ),
  ]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {QUEUES.map(({ key, label, href }) => {
          const count = waiting[key];
          return count === null ? null : <Stat key={key} label={label} value={count} href={href} />;
        })}
      </div>

      <Card className="mt-6">
        <Heading>Newest profiles to review</Heading>
        {people.ok && people.data.items.length > 0 ? (
          <ul className="divide-y divide-border">
            {people.data.items.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link href={`/users/${u.id}`} className="font-semibold hover:underline">
                  {u.displayName}
                  {u.onboardingCompleted ? null : (
                    <span className="ms-2 text-xs font-normal text-muted">(still signing up)</span>
                  )}
                </Link>
                <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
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

function Stat({ label, value, href }: { label: string; value: number; href: string }) {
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

/** The numbers are for the people who run the place; the others see their queues only. */
async function Numbers() {
  const admin = await call((api) => api.GET('/v1/admin/auth/me'));
  return canSee(admin.role, ['ADMIN']) ? <Metrics /> : null;
}

export default function OverviewPage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageTitle title="Overview" />
      <Suspense fallback={<p className="text-muted">Loading queues…</p>}>
        <Queues />
      </Suspense>
      <Suspense fallback={<p className="text-muted">Counting…</p>}>
        <Numbers />
      </Suspense>
      <Card>
        <Heading>API connection</Heading>
        <Suspense fallback={<p className="text-sm text-muted">Checking…</p>}>
          <ApiStatus />
        </Suspense>
      </Card>
    </div>
  );
}
