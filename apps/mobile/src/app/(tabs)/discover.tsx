import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { CreateButton } from '@/components/CreateButton';
import { AppText } from '@/components/ui/AppText';
import { RoundButton } from '@/components/ui/RoundButton';
import { UnderlineTabs } from '@/components/ui/UnderlineTabs';
import { useUnreadCount } from '@/features/notifications/queries';
import { CityCircles } from '@/features/circles/CityCircles';
import { CityEvents } from '@/features/events/EventList';
import { CityPlans } from '@/features/plans/PlanLists';
import { useMe } from '@/features/profile/queries';
import { CityThrift } from '@/features/thrift/CityThrift';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';

type Tab = 'plans' | 'events' | 'circles' | 'thrift';
const TABS: Tab[] = ['plans', 'events', 'circles', 'thrift'];

/** Discover: the plans, events and circles around the person, and what people sell. */
export default function DiscoverScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  // The tab lives in the address, so a link (Home's "Explore circles") can ask for one.
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  const tab = TABS.find((key) => key === asked) ?? 'plans';
  const setTab = (next: Tab) => router.setParams({ tab: next });
  const [searchingEvents, setSearchingEvents] = useState(false);
  const me = useMe().data;
  const unread = useUnreadCount().data?.count ?? 0;

  const header = (
    <View>
      <View style={[styles.titleRow, { paddingHorizontal: layout.screenPadding }]}>
        <View>
          <AppText variant="display" accessibilityRole="header">
            {t('discover.title')}
          </AppText>
          {tab === 'events' && me?.city ? (
            <View style={styles.cityRow}>
              <Ionicons name="location-outline" size={15} color={colors.textSecondary} />
              <AppText color="textSecondary">{cityName(me.city)}</AppText>
            </View>
          ) : null}
        </View>
        <View style={styles.headerActions}>
          <RoundButton
            icon="search-outline"
            label={t('search.open')}
            onPress={() => router.push('/search' as Href)}
          />
          <RoundButton
            icon="ticket-outline"
            label={t('events.tickets')}
            onPress={() => router.push('/tickets' as Href)}
          />
          <RoundButton
            icon="notifications-outline"
            label={t('header.notifications')}
            onPress={() => router.push('/notifications')}
          >
            {unread > 0 ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
          </RoundButton>
        </View>
      </View>

      <View style={[styles.tabs, { paddingEnd: layout.screenPadding }]}>
        <View style={styles.flex}>
          <UnderlineTabs
            tabs={TABS}
            selected={tab}
            onSelect={setTab}
            label={(key) => t(`discover.tabs.${key}`)}
            inset={layout.screenPadding}
          />
        </View>
        {tab !== 'thrift' ? (
          <RoundButton
            icon="filter-outline"
            label={t(`search.within.${tab}`)}
            // Events are narrowed where they are; the other tabs open the search screen.
            onPress={() =>
              tab === 'events'
                ? setSearchingEvents((on) => !on)
                : router.push(`/search?tab=${tab}` as Href)
            }
          />
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Stays in place while the list under it scrolls. */}
      {header}
      {tab === 'circles' ? (
        <CityCircles />
      ) : tab === 'plans' ? (
        <CityPlans />
      ) : tab === 'events' ? (
        <CityEvents searching={searchingEvents} onCloseSearch={() => setSearchingEvents(false)} />
      ) : (
        <CityThrift />
      )}

      <CreateButton />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  headerActions: { flexDirection: 'row', gap: 10 },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { position: 'absolute', top: 10, end: 11, width: 9, height: 9, borderRadius: 5 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
});
