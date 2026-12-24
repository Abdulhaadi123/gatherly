import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm, SelectAll } from '@/components/forms';
import { Badge, Empty, NextPage, PageTitle, SearchForm, Tabs, dateTime } from '@/components/ui';
import { approveManyAction } from '@/lib/actions/people';
import { call } from '@/lib/api';
import { canSee } from '@/lib/nav';

export const metadata: Metadata = { title: 'People' };

const STATUSES = ['PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DEACTIVATED'] as const;
type Status = (typeof STATUSES)[number];
/** The boxes in the table belong to the form under it. */
const APPROVE_FORM = 'approve-many';

export default async function UsersPage({ searchParams }: PageProps<'/users'>) {
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) as Status | undefined;
  const q =
    typeof params.q === 'string' && params.q.trim().length >= 2 ? params.q.trim() : undefined;
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;

  const [page, admin] = await Promise.all([
    call((api) =>
      api.GET('/v1/admin/users', { params: { query: { status, q, cursor, limit: 25 } } }),
    ),
    call((api) => api.GET('/v1/admin/auth/me')),
  ]);
  // Several at once: only in the list of people who wait, for those who may approve.
  const choosing = status === 'PENDING_APPROVAL' && canSee(admin.role, ['ADMIN', 'MODERATOR']);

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

      <Tabs
        items={[
          { href: link({ status: undefined }), label: 'All', active: !status },
          ...STATUSES.map((s) => ({
            href: link({ status: s }),
            label: s.replaceAll('_', ' ').toLowerCase(),
            active: s === status,
          })),
        ]}
      >
        <SearchForm action="/users" placeholder="Search name or email" q={q} keep={{ status }} />
      </Tabs>

      {page.items.length === 0 ? (
        <Empty>No people match.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-border bg-surface">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <tr>
                {choosing ? (
                  <th className="py-3 ps-4 text-start">
                    <SelectAll form={APPROVE_FORM} name="ids" />
                  </th>
                ) : null}
                {['Name', 'Status', 'City', 'Profile', 'Photos', 'Reports', 'Joined'].map((h) => (
                  <th key={h} className="px-3 py-3 text-start font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {page.items.map((u) => (
                <tr key={u.id} className="hover:bg-surface-muted">
                  {choosing ? (
                    <td className="py-3 ps-4">
                      <input
                        type="checkbox"
                        name="ids"
                        value={u.id}
                        form={APPROVE_FORM}
                        disabled={!u.onboardingCompleted}
                        aria-label={`Select ${u.displayName}`}
                      />
                    </td>
                  ) : null}
                  <td className="px-3 py-3">
                    <Link href={`/users/${u.id}`} className="font-semibold hover:underline">
                      {u.displayName}
                    </Link>
                    <p className="text-xs text-muted">
                      {u.email} {u.emailVerified ? '✓' : ''}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <Badge value={u.status} />
                    {u.status === 'PENDING_APPROVAL' && !u.onboardingCompleted ? (
                      <p className="mt-1 text-xs text-muted">still signing up</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">{u.city ?? '–'}</td>
                  <td className="px-3 py-3">{u.profileCompletion}%</td>
                  <td className="px-3 py-3">{u.photoCount}</td>
                  <td className="px-3 py-3">
                    {u.openReports > 0 ? (
                      <span className="font-semibold text-danger">{u.openReports}</span>
                    ) : (
                      0
                    )}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-muted">
                    {dateTime(u.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {choosing ? (
            <div className="border-t border-border p-4">
              <ActionForm
                id={APPROVE_FORM}
                action={approveManyAction}
                label="Approve the selected people"
                confirm="Let everyone you ticked into the app?"
              />
            </div>
          ) : null}
        </div>
      )}
      <NextPage
        show={page.nextCursor !== null}
        href={link({ cursor: page.nextCursor ?? undefined })}
      />
    </div>
  );
}
