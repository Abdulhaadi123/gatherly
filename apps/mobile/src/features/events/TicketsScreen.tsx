import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList, type PagedSource } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PlanCard } from '@/features/plans/PlanCard';
import { type Plan, useJoinedPlans, useMyPlans } from '@/features/plans/queries';
import { flattenPages } from '@/lib/paging';
import { rupees } from '@/lib/money';
import { useTheme } from '@/theme/theme';
import { EventCard } from './EventCard';
import { type EventCard as Listed, useEarnings, useEvents, useHostedEvents } from './queries';

const TABS = ['going', 'hosting', 'past'] as const;
type Tab = (typeof TABS)[number];
const KINDS = ['all', 'plans', 'events'] as const;
type Kind = (typeof KINDS)[number];

type Item = { event: Listed } | { plan: Plan };

/** My events: the ones I am going to, the ones I run, and the ones that are over. */
export function TicketsScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<Tab>(TABS.find((key) => key === asked) ?? 'going');
  const [kind, setKind] = useState<Kind>('all');
  const list = useTickets(tab, kind);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('events.tickets')} />
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {TABS.map((key) => (
          <Chip
            key={key}
            soft
            label={t(`events.ticketTabs.${key}`)}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {KINDS.map((key) => (
          <Chip
            key={key}
            label={t(`events.ticketKinds.${key}`)}
            selected={kind === key}
            onPress={() => setKind(key)}
          />
        ))}
      </View>
      {tab === 'hosting' && kind !== 'plans' ? <Earnings /> : null}
      <PagedList
        query={list}
        keyOf={(item) => ('event' in item ? item.event.id : item.plan.id)}
        emptyText={t(`events.ticketEmpty.${tab}`)}
        render={(item) =>
          'event' in item ? <EventCard event={item.event} /> : <PlanCard plan={item.plan} />
        }
      />
    </View>
  );
}

/** Events and plans of one tab, as a single list. Only what is on screen is fetched. */
function useTickets(tab: Tab, kind: Kind): PagedSource<Item> {
  const wantEvents = kind !== 'plans';
  const wantPlans = kind !== 'events';
  const going = useEvents({ going: true }, wantEvents && tab === 'going');
  const past = useEvents({ going: true, when: 'past' }, wantEvents && tab === 'past');
  const hosting = useHostedEvents(wantEvents && tab === 'hosting');
  const joined = useJoinedPlans(wantPlans && tab !== 'hosting');
  const mine = useMyPlans(wantPlans && tab !== 'going');

  const events = tab === 'going' ? going : tab === 'past' ? past : hosting;
  const sources = [
    ...(wantEvents ? [events] : []),
    ...(wantPlans && tab !== 'hosting' ? [joined] : []),
    ...(wantPlans && tab !== 'going' ? [mine] : []),
  ];

  const inThisTab = (plan: Plan) => (tab === 'past') !== (plan.status === 'ACTIVE');
  const plans = [
    ...(tab !== 'hosting' ? flattenPages(joined.data).filter((p) => p.myStatus === 'joined') : []),
    ...(tab !== 'going' ? flattenPages(mine.data) : []),
  ].filter(inThisTab);
  const items: Item[] = [
    ...(wantEvents ? flattenPages(events.data).map((event) => ({ event })) : []),
    ...(wantPlans ? plans.map((plan) => ({ plan })) : []),
  ];

  return {
    data: { pages: [{ items }] },
    error: sources.find((q) => q.isError)?.error,
    isPending: sources.some((q) => q.isPending),
    isError: sources.some((q) => q.isError),
    isRefetching: sources.some((q) => q.isRefetching),
    isFetchingNextPage: sources.some((q) => q.isFetchingNextPage),
    hasNextPage: sources.some((q) => q.hasNextPage),
    refetch: () => Promise.all(sources.map((q) => q.refetch())),
    fetchNextPage: () =>
      Promise.all(sources.filter((q) => q.hasNextPage).map((q) => q.fetchNextPage())),
  };
}

/** What a host of paid events is owed, and where it will be sent. */
function Earnings() {
  const { layout } = useTheme();
  const { t } = useTranslation();
  const earnings = useEarnings().data;

  return (
    <View style={{ paddingHorizontal: layout.screenPadding, paddingBottom: 10 }}>
      <Card style={styles.earnings}>
        <View style={styles.flex}>
          <AppText variant="caption" color="textSecondary">
            {t('events.owed')}
          </AppText>
          <AppText variant="title">{rupees(earnings?.balanceMinor ?? 0)}</AppText>
          <AppText variant="caption" color="textSecondary">
            {t('events.paidOut', { amount: rupees(earnings?.paidOutMinor ?? 0) })}
          </AppText>
        </View>
        <Button
          compact
          variant="secondary"
          label={t('events.payoutAccount.title')}
          onPress={() => router.push('/payout-account' as Href)}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  earnings: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
