import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { useTheme } from '@/theme/theme';
import { EventCard } from './EventCard';
import { rupees } from './logic';
import { useEarnings, useEvents, useHostedEvents } from './queries';

const TABS = ['going', 'hosting', 'past'] as const;
type Tab = (typeof TABS)[number];

/** My events: the ones I am going to, the ones I run, and the ones that are over. */
export function TicketsScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<Tab>(TABS.find((key) => key === asked) ?? 'going');
  const going = useEvents({ going: true }, tab === 'going');
  const past = useEvents({ going: true, when: 'past' }, tab === 'past');
  const hosting = useHostedEvents();
  const list = tab === 'going' ? going : tab === 'past' ? past : hosting;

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
      {tab === 'hosting' ? <Earnings /> : null}
      <PagedList
        query={list}
        keyOf={(event) => event.id}
        emptyText={t(`events.ticketEmpty.${tab}`)}
        render={(event) => <EventCard event={event} />}
      />
    </View>
  );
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
