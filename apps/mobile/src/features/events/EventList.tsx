import { type ReactElement, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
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
import { EventCard } from './EventCard';
import { EVENT_CATEGORIES, type EventCategory } from './logic';
import { useEvents, useTopHosts } from './queries';

type View_ = 'all' | 'going' | 'past';
const VIEWS: View_[] = ['all', 'going', 'past'];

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
  host: { alignItems: 'center', width: 92, gap: 4 },
  spinner: { margin: 28 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 24 },
});
