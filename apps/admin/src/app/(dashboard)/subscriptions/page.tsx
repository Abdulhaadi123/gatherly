import type { Metadata } from 'next';
import { GrantForm } from '@/components/forms';
import { Badge, Card, Empty, NextPage, PageTitle, Tabs, dateTime } from '@/components/ui';
import { grantMeetAction } from '@/lib/actions/money';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Subscriptions' };

const TABS = ['plus', 'boosts', 'give'] as const;
const LABEL = { plus: 'Meet plans', boosts: 'Profile boosts', give: 'Give one' } as const;

export default async function SubscriptionsPage({ searchParams }: PageProps<'/subscriptions'>) {
  const params = await searchParams;
  const tab = TABS.find((t) => t === params.tab) ?? 'plus';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Subscriptions" />
      <Tabs
        items={TABS.map((t) => ({
          href: `/subscriptions?tab=${t}`,
          label: LABEL[t],
          active: t === tab,
        }))}
      />
      {tab === 'plus' ? <Plus cursor={cursor} /> : null}
      {tab === 'boosts' ? <Boosts cursor={cursor} /> : null}
      {tab === 'give' ? (
        <Card>
          <p className="mb-4 text-sm text-muted">
            For support and testing. Refunds of store purchases are decided by Google Play or the
            App Store, and show up in these lists on their own.
          </p>
          <GrantForm action={grantMeetAction} />
        </Card>
      ) : null}
    </div>
  );
}

async function Plus({ cursor }: { cursor?: string }) {
  const page = await call((api) =>
    api.GET('/v1/admin/subscriptions', { params: { query: { cursor, limit: 25 } } }),
  );
  if (page.items.length === 0) return <Empty>Nobody has a Meet plan yet.</Empty>;
  return (
    <div className="flex flex-col gap-3">
      {page.items.map((s) => (
        <Card key={s.id}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="font-bold">
              {s.user.displayName} <span className="font-normal text-muted">({s.user.email})</span>
            </p>
            <Badge value={s.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {s.plan === 'PREMIUM' ? 'Premium' : `Plus ${s.plan.toLowerCase()}`} ·{' '}
            {s.granted ? 'given by an admin' : s.store.replaceAll('_', ' ').toLowerCase()} ·{' '}
            {s.autoRenew ? 'renews' : 'ends'} {dateTime(s.expiresAt)}
          </p>
        </Card>
      ))}
      <NextPage
        show={page.nextCursor !== null}
        href={`/subscriptions?tab=plus&cursor=${page.nextCursor}`}
      />
    </div>
  );
}

async function Boosts({ cursor }: { cursor?: string }) {
  const page = await call((api) =>
    api.GET('/v1/admin/boosts', { params: { query: { cursor, limit: 25 } } }),
  );
  if (page.items.length === 0) return <Empty>No profile has been boosted yet.</Empty>;
  return (
    <div className="flex flex-col gap-3">
      {page.items.map((b) => (
        <Card key={b.id}>
          <p className="text-sm font-bold">
            {b.user.displayName} <span className="font-normal text-muted">({b.user.email})</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {b.granted ? 'Given by an admin' : 'Paid for'} · shown to {b.audience.toLowerCase()}
            {b.minAge || b.maxAge ? `, ages ${b.minAge ?? 18}–${b.maxAge ?? 'any'}` : ''} · ends{' '}
            {dateTime(b.endsAt)}
          </p>
          <p className="mt-1 text-sm">
            Shown {b.impressions} times, {b.likesGained} likes, {b.passesGained} passes
          </p>
        </Card>
      ))}
      <NextPage
        show={page.nextCursor !== null}
        href={`/subscriptions?tab=boosts&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
