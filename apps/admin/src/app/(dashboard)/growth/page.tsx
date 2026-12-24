import type { Metadata } from 'next';
import { PageTitle, Tabs } from '@/components/ui';
import { Campaigns } from './campaigns';
import { Promos } from './promos';
import { Support } from './support';

export const metadata: Metadata = { title: 'Growth' };

const TABS = ['promos', 'campaigns', 'support'] as const;
const LABEL = {
  promos: 'Promos',
  campaigns: 'Notifications to everybody',
  support: 'Help us grow',
} as const;

export default async function GrowthPage({ searchParams }: PageProps<'/growth'>) {
  const params = await searchParams;
  const tab = TABS.find((t) => t === params.tab) ?? 'promos';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Growth" />
      <Tabs
        items={TABS.map((t) => ({
          href: `/growth?tab=${t}`,
          label: LABEL[t],
          active: t === tab,
        }))}
      />
      {tab === 'promos' ? <Promos cursor={cursor} /> : null}
      {tab === 'campaigns' ? <Campaigns cursor={cursor} /> : null}
      {tab === 'support' ? <Support /> : null}
    </div>
  );
}
