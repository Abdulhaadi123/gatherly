import type { Metadata } from 'next';
import Link from 'next/link';
import { ConfirmForm, ReasonForm } from '@/components/forms';
import {
  Badge,
  Card,
  Empty,
  NextPage,
  PageTitle,
  SearchForm,
  Tabs,
  dateTime,
} from '@/components/ui';
import { cancelEventAction, featureEventAction } from '@/lib/actions/content';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Events' };

const WHEN = ['upcoming', 'past'] as const;

export default async function EventsPage({ searchParams }: PageProps<'/events'>) {
  const params = await searchParams;
  const when = WHEN.find((w) => w === params.when) ?? 'upcoming';
  const q =
    typeof params.q === 'string' && params.q.trim().length >= 2 ? params.q.trim() : undefined;
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;
  const page = await call((api) =>
    api.GET('/v1/admin/events', { params: { query: { when, q, cursor, limit: 25 } } }),
  );
  const search = q ? `&q=${encodeURIComponent(q)}` : '';

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Events" />
      <Tabs
        items={WHEN.map((w) => ({
          href: `/events?when=${w}${search}`,
          label: w,
          active: w === when,
        }))}
      >
        <SearchForm action="/events" placeholder="Part of the name" q={q} keep={{ when }} />
      </Tabs>

      {page.items.length === 0 ? (
        <Empty>Nothing here.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {page.items.map((e) => (
            <Card key={e.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-lg font-bold">{e.title}</p>
                <Badge value={e.status} />
              </div>
              <p className="text-sm text-muted">
                {dateTime(e.startsAt)} · {e.city} · {e.attendeeCount} with a seat
                {e.isPaid ? ' · paid' : ' · free'}
                {e.isFeatured ? ' · featured' : ''}
                {e.tier ? ` · tier ${e.tier} only` : ''}
              </p>
              {e.host ? (
                <p className="mt-1 text-sm">
                  Host:{' '}
                  <Link href={`/users/${e.host.id}`} className="hover:underline">
                    {e.host.displayName}
                  </Link>{' '}
                  ({e.host.email})
                </p>
              ) : null}
              {e.openReports > 0 ? (
                <p className="mt-1 text-sm font-semibold text-danger">
                  {e.openReports} open report{e.openReports === 1 ? '' : 's'}
                </p>
              ) : null}
              {e.status === 'PUBLISHED' && when === 'upcoming' ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <ConfirmForm
                    action={featureEventAction.bind(null, e.id, !e.isFeatured)}
                    label={e.isFeatured ? 'Stop featuring' : 'Feature'}
                    confirm={e.isFeatured ? 'Stop featuring this event?' : 'Feature this event?'}
                  />
                  <ReasonForm
                    action={cancelEventAction.bind(null, e.id)}
                    label="Cancel event"
                    placeholder="Why? (kept in the audit log)"
                    needsReason={false}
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
        href={`/events?when=${when}${search}&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
