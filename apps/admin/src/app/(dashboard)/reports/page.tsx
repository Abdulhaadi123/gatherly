import type { Metadata } from 'next';
import Link from 'next/link';
import { ResolutionForm } from '@/components/forms';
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
import { resolveReportAction, takeDownReportAction } from '@/lib/actions/content';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Reports' };

const STATUSES = ['OPEN', 'REVIEWING', 'ACTIONED', 'DISMISSED'] as const;

type Media = { kind: 'image' | 'video' | 'audio'; url: string };

/** Signed, short-lived storage links. A video or voice note loads only when it is played. */
function ReportedMedia({ media }: { media: Media[] }) {
  return (
    <div className="mt-3 flex flex-wrap items-start gap-3">
      {media.map((m) =>
        m.kind === 'video' ? (
          <video key={m.url} src={m.url} controls preload="none" className="h-56 rounded-xl" />
        ) : m.kind === 'audio' ? (
          <audio key={m.url} src={m.url} controls preload="none" />
        ) : (
          <a key={m.url} href={m.url} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.url} alt="Reported picture" className="h-56 rounded-xl object-contain" />
          </a>
        ),
      )}
    </div>
  );
}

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
      <Tabs items={statusTabs('/reports', STATUSES, status)} />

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
                  <p className="whitespace-pre-wrap text-sm">{r.content.text || 'No text.'}</p>
                  {r.content.media.length > 0 ? <ReportedMedia media={r.content.media} /> : null}
                  <p className="mt-2 text-xs text-muted">
                    {r.content.author ? (
                      <>
                        By{' '}
                        <Link href={`/users/${r.content.author.id}`} className="hover:underline">
                          {r.content.author.displayName}
                        </Link>
                      </>
                    ) : (
                      'Made by the app'
                    )}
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
