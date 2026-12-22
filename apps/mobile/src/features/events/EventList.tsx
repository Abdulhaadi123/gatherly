import { router } from 'expo-router';
import { type ReactElement, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { errorKey } from '@/features/auth/errors';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { EventCard, useEventTime } from './EventCard';
import { EVENT_CATEGORIES, type EventCategory } from './logic';
import { useEvents, useTopHosts } from './queries';

type View_ = 'all' | 'going' | 'past';
const VIEWS: View_[] = ['all', 'going', 'past'];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** The Events tab of Discover: well-rated hosts, then what is coming up in my city. */
export function CityEvents({ header }: { header: ReactElement }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<View_>('all');
  const [category, setCategory] = useState<EventCategory>();
  const events = useEvents({
    when: view === 'past' ? 'past' : 'upcoming',
    going: view === 'going' || undefined,
    category,
  });
  const hosts = useTopHosts().data?.items ?? [];
  const soon = useEvents();
  const time = useEventTime();

  /** A short list of the next seven days, to send to a friend or a group. */
  function shareWeek() {
    const until = Date.now() + WEEK_MS;
    const lines = flattenPages(soon.data)
      .filter((event) => new Date(event.startsAt).getTime() < until)
      .slice(0, 10)
      .map((event) => `• ${event.title} (${time(event.startsAt)})`);
    void Share.share({
      message: lines.length
        ? [t('events.weekShare'), ...lines].join('\n')
        : t('events.weekShareNone'),
    });
  }
  const pad = { paddingHorizontal: layout.screenPadding };

  return (
    <FlatList
      data={flattenPages(events.data)}
      keyExtractor={(event) => event.id}
      contentContainerStyle={{
        gap: 12,
        paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 90,
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={events.isRefetching && !events.isFetchingNextPage}
          onRefresh={() => void events.refetch()}
          tintColor={colors.primary}
        />
      }
      onEndReached={() =>
        events.hasNextPage && !events.isFetchingNextPage && void events.fetchNextPage()
      }
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View style={styles.head}>
          {header}
          {hosts.length > 0 ? (
            <>
              <AppText variant="heading" style={pad}>
                {t('events.topHosts')}
              </AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.row, pad]}
              >
                {hosts.map((host, index) => (
                  <View key={host.user.id} style={styles.host}>
                    <Avatar uri={host.user.photoUrl} name={host.user.displayName} size={60} />
                    <AppText variant="caption" numberOfLines={1}>
                      {index + 1}. {host.user.displayName}
                    </AppText>
                    <AppText variant="caption" color="textSecondary">
                      {host.average.toFixed(1)} ★ ({host.count})
                    </AppText>
                  </View>
                ))}
              </ScrollView>
            </>
          ) : null}
          <View style={[styles.row, pad]}>
            {VIEWS.map((key) => (
              <Chip
                key={key}
                soft
                label={t(`events.view.${key}`)}
                selected={view === key}
                onPress={() => setView(key)}
              />
            ))}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.row, pad]}
          >
            {EVENT_CATEGORIES.map((key) => (
              <Chip
                key={key}
                label={t(`events.category.${key}`)}
                selected={category === key}
                onPress={() => setCategory(category === key ? undefined : key)}
              />
            ))}
          </ScrollView>
          <View style={[styles.links, pad]}>
            <Button
              compact
              variant="secondary"
              icon="people-outline"
              label={t('events.browseCircles')}
              onPress={() => router.setParams({ tab: 'circles' })}
            />
            <Button
              compact
              variant="secondary"
              icon="share-social-outline"
              label={t('events.shareWeekAction')}
              onPress={shareWeek}
            />
          </View>
        </View>
      }
      renderItem={({ item }) => (
        <View style={pad}>
          <EventCard event={item} />
        </View>
      )}
      ListFooterComponent={
        events.isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : undefined
      }
      ListEmptyComponent={
        events.isPending ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : (
          <View style={[styles.empty, pad]}>
            <AppText color="textSecondary" align="center">
              {events.isError ? t(errorKey(events.error)) : t(`events.empty.${view}`)}
            </AppText>
            {events.isError ? (
              <Button label={t('common.retry')} onPress={() => void events.refetch()} />
            ) : null}
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  head: { gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  host: { alignItems: 'center', width: 92, gap: 4 },
  spinner: { margin: 28 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 24 },
});
