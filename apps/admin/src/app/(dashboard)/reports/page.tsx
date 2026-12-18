import type { Metadata } from 'next';
import Link from 'next/link';
import { ResolutionForm } from '@/components/forms';
import { Badge, Card, Empty, NextPage, PageTitle, dateTime } from '@/components/ui';
import { resolveReportAction, takeDownReportAction } from '@/lib/actions';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Reports' };

const STATUSES = ['OPEN', 'REVIEWING', 'ACTIONED', 'DISMISSED'] as const;

export default async function ReportsPage({ searchParams }: PageProps<'/reports'>) {
  const params = await searchParams;
  const status = STATUSES.find((s) => s === params.status) ?? 'OPEN';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/reports', { params: { query: { status, cursor, limit: 25 } } }),
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Reports" />
      <p className="mb-4 text-sm text-muted">
        Read what was reported, then take it down or dismiss the report. Suspend or ban from the
        person&apos;s page if needed.
      </p>
      <div className="mb-5 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/reports?status=${s}`}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${status === s ? 'bg-primary text-white' : 'border border-border'}`}
          >
            {s.toLowerCase()}
          </Link>
        ))}
      </div>

      {page.items.length === 0 ? (
        <Empty>No reports here.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {page.items.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  {r.targetType === 'USER' ? (
                    <Link href={`/users/${r.targetId}`} className="hover:underline">
                      {r.targetName ?? 'Unknown person'}
                    </Link>
                  ) : (
                    r.targetType
                  )}{' '}
                  <span className="font-normal text-muted">
                    reported for {r.reason.replaceAll('_', ' ')}
                  </span>
                </p>
                <Badge value={r.status} />
              </div>
              {r.content ? (
                <div className="mt-3 rounded-2xl border border-border bg-background p-3">
                  <p className="whitespace-pre-wrap text-sm">
                    {r.content.text || 'No text (a picture or a poll).'}
                  </p>
                  <p className="mt-2 text-xs text-muted">
                    By{' '}
                    <Link href={`/users/${r.content.author.id}`} className="hover:underline">
                      {r.content.author.displayName}
                    </Link>
                    {r.content.anonymous ? ' · posted anonymously' : ''}
                    {r.content.removed ? ' · already removed' : ''}
                  </p>
                </div>
              ) : null}
              {r.details ? <p className="mt-2 text-sm">&ldquo;{r.details}&rdquo;</p> : null}
              <p className="mt-1 text-xs text-muted">
                by {r.reporter.displayName} · {dateTime(r.createdAt)}
              </p>
              {r.resolution ? <p className="mt-2 text-sm">Resolution: {r.resolution}</p> : null}
              {r.status === 'OPEN' || r.status === 'REVIEWING' ? (
                <div className="mt-4 flex flex-col gap-3">
                  {r.status === 'OPEN' ? (
                    <ResolutionForm
                      action={resolveReportAction.bind(null, r.id, 'REVIEWING')}
                      label="Start review"
                      danger
                    />
                  ) : null}
                  {r.content && !r.content.removed ? (
                    <ResolutionForm
                      action={takeDownReportAction.bind(null, r.id)}
                      label="Take it down"
                      danger
                    />
                  ) : null}
                  <ResolutionForm
                    action={resolveReportAction.bind(null, r.id, 'ACTIONED')}
                    label="Action taken"
                  />
                  <ResolutionForm
                    action={resolveReportAction.bind(null, r.id, 'DISMISSED')}
                    label="Dismiss"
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
        href={`/reports?status=${status}&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
