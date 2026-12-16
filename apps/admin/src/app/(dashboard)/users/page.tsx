import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Empty, NextPage, PageTitle, dateTime } from '@/components/ui';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'People' };

const STATUSES = ['PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DEACTIVATED'] as const;
type Status = (typeof STATUSES)[number];

export default async function UsersPage({ searchParams }: PageProps<'/users'>) {
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) as Status | undefined;
  const q =
    typeof params.q === 'string' && params.q.trim().length >= 2 ? params.q.trim() : undefined;
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;

  const page = await call((api) =>
    api.GET('/v1/admin/users', { params: { query: { status, q, cursor, limit: 25 } } }),
  );

  const link = (extra: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const merged = { status, q, ...extra };
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v);
    const s = next.toString();
    return s ? `/users?${s}` : '/users';
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle title="People" />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Link
          href={link({ status: undefined })}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${!status ? 'bg-primary text-white' : 'border border-border'}`}
        >
          All
        </Link>
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={link({ status: s })}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${status === s ? 'bg-primary text-white' : 'border border-border'}`}
          >
            {s.replaceAll('_', ' ').toLowerCase()}
          </Link>
        ))}
        <form action="/users" className="ms-auto flex gap-2">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <input
            name="q"
            defaultValue={q}
            placeholder="Search name or email"
            aria-label="Search"
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-sm"
          />
          <button className="rounded-full border border-border px-4 py-1.5 text-sm font-semibold">
            Search
          </button>
        </form>
      </div>

      {page.items.length === 0 ? (
        <Empty>No people match.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-border bg-surface">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <tr>
                {['Name', 'Status', 'City', 'Profile', 'Photos', 'Reports', 'Joined'].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {page.items.map((u) => (
                <tr key={u.id} className="hover:bg-surface-muted">
                  <td className="px-4 py-3">
                    <Link href={`/users/${u.id}`} className="font-semibold hover:underline">
                      {u.displayName}
                    </Link>
                    <p className="text-xs text-muted">
                      {u.email} {u.emailVerified ? '✓' : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge value={u.status} />
                    {u.status === 'PENDING_APPROVAL' && !u.onboardingCompleted ? (
                      <p className="mt-1 text-xs text-muted">still signing up</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{u.city ?? '–'}</td>
                  <td className="px-4 py-3">{u.profileCompletion}%</td>
                  <td className="px-4 py-3">{u.photoCount}</td>
                  <td className="px-4 py-3">
                    {u.openReports > 0 ? (
                      <span className="font-semibold text-danger">{u.openReports}</span>
                    ) : (
                      0
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">
                    {dateTime(u.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <NextPage
        show={page.nextCursor !== null}
        href={link({ cursor: page.nextCursor ?? undefined })}
      />
    </div>
  );
}
