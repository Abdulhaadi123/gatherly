import type { Metadata } from 'next';
import { Empty, NextPage, PageTitle, dateTime } from '@/components/ui';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Audit log' };

export default async function AuditPage({ searchParams }: PageProps<'/audit'>) {
  const params = await searchParams;
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/audit-logs', { params: { query: { cursor, limit: 50 } } }),
  );

  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle title="Audit log" />
      <p className="mb-4 text-sm text-muted">
        Every admin action, newest first. Entries cannot be edited or removed.
      </p>
      {page.items.length === 0 ? (
        <Empty>No entries yet.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-border bg-surface">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <tr>
                {['When', 'Who', 'Action', 'Target', 'Details'].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {page.items.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 whitespace-nowrap text-muted">
                    {dateTime(e.createdAt)}
                  </td>
                  <td className="px-4 py-3">{e.admin.displayName}</td>
                  <td className="px-4 py-3 font-mono text-xs">{e.action}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">
                    {e.entityType}
                    {e.entityId ? ` ${e.entityId.slice(0, 8)}…` : ''}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">
                    {e.metadata ? JSON.stringify(e.metadata) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <NextPage show={page.nextCursor !== null} href={`/audit?cursor=${page.nextCursor}`} />
    </div>
  );
}
